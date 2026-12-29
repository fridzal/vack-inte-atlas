// Ett spelrum. Servern bestämmer allt: vems tur det är, vilken flagga,
// hur mycket tid som är kvar och vem som tappar liv.

import { lander } from "./lander.js"
import { arRatt } from "./svar.js"

const MAX_SPELARE = 8
const TIDER = [10, 8, 6, 5, 4]    // sekunder per tur, i läget "egen"
const VARV_PER_TID = 3            // så många varv runt ringen innan tiden krymper
const KORTASTE_BOMB = 15          // läget "gemensam": Atlas vaknar någon gång
const LANGSTA_BOMB = 35           // mellan de här två, och ingen vet när
const NYSS_VISADE = 20            // flaggor som får vänta när leken blandas om
const MINUTER_UTAN_SPEL = 15      // sedan stängs ett bortglömt rum
const PAUS_KAST = 900             // millisekunder medan Atlas flyger
const PAUS_VAKEN = 2400           // millisekunder medan Atlas är arg
const BYTESTID = 3000             // millisekunder det kostar att byta flagga

const FIGURER = ["bjorn", "hare", "gravling", "alg", "uggla", "varg", "baver", "tvattbjorn"]

export class Rum {
    constructor() {
        this.spelare = []         // { id, namn, figur, liv, plats, ratt, uppkoppling }
        this.fas = "lobby"        // "lobby", "spel" eller "slut"
        this.lage = "egen"        // "egen" eller "gemensam"
        this.startliv = 3
        this.turId = null         // id på den som har Atlas
        this.land = null
        this.kortlek = null       // blandade länder som inte visats än
        this.visade = []          // koderna på dem som har visats
        this.varv = 0             // hela varv runt ringen i det här spelet
        this.turerIVarvet = 0
        this.vaknar = 0           // klockslaget då Atlas vaknar
        this.klocka = null
        this.stangning = null

        // Kort paus mellan turerna, så att alla hinner se vad som hände
        this.paus = false
        this.pausKlocka = null
        this.kvarAvBomben = 0

        // Den som har Atlas väntar på en ny flagga (bara i läget "gemensam")
        this.byter = false
        this.bytesKlocka = null

        // Det senaste som hände, så att skärmarna kan spela rätt animation
        this.handelse = { nr: 0, typ: "", id: null, text: "" }
    }

    // --- Någon kopplar upp sig ---

    fetch(request) {
        const [skarm, uppkoppling] = Object.values(new WebSocketPair())
        uppkoppling.accept()

        if (this.spelare.length >= MAX_SPELARE) {
            uppkoppling.send(JSON.stringify({ typ: "stopp", text: "Rummet är fullt." }))
            uppkoppling.close(1000, "fullt")
            return new Response(null, { status: 101, webSocket: skarm })
        }

        const val = new URL(request.url).searchParams
        const onskatNamn = val.get("namn") || ""
        const spelare = {
            id: crypto.randomUUID(),
            namn: this.ledigtNamn(onskatNamn),
            figur: this.ledigFigur(val.get("figur")),
            liv: 0,               // den som kommer mitt i ett spel får titta på
            plats: 0,             // slutplacering, 0 = var inte med
            ratt: 0,              // antal rätta svar
            uppkoppling: uppkoppling
        }

        this.spelare.push(spelare)

        uppkoppling.addEventListener("message", (event) => this.taEmot(spelare, event.data))
        uppkoppling.addEventListener("close", () => this.lamna(spelare))
        uppkoppling.addEventListener("error", () => this.lamna(spelare))

        this.vantaPaSpel()
        this.berattaForAlla()

        return new Response(null, { status: 101, webSocket: skarm })
    }

    // Är den önskade figuren upptagen får man nästa lediga
    ledigFigur(onskad) {
        const lediga = FIGURER.filter((f) => !this.spelare.some((s) => s.figur === f))
        return lediga.includes(onskad) ? onskad : lediga[0]
    }

    ledigtNamn(onskat) {
        const namn = onskat.trim().slice(0, 16) || "Spelare"
        let forslag = namn
        let nummer = 2

        while (this.spelare.some((s) => s.namn === forslag)) {
            forslag = `${namn} ${nummer}`
            nummer = nummer + 1
        }

        return forslag
    }

    lamna(spelare) {
        const plats = this.spelare.indexOf(spelare)
        if (plats === -1) {
            return
        }

        const hadeAtlas = this.fas === "spel" && spelare.id === this.turId
        const nasta = hadeAtlas ? this.nastaSpelare() : null

        this.spelare.splice(plats, 1)

        if (this.spelare.length === 0) {
            clearTimeout(this.klocka)
            clearTimeout(this.pausKlocka)
            clearTimeout(this.stangning)
            this.avbrytByte()
            this.fas = "lobby"
            return
        }

        if (this.fas === "spel" && this.levande().length <= 1) {
            this.avslutaSpel()
        } else if (hadeAtlas) {
            this.turId = nasta.id
            this.pausa(PAUS_KAST, () => this.nyFlagga())
        }

        this.berattaForAlla()
    }

    // --- Någon gör något ---

    taEmot(spelare, text) {
        let handelse
        try {
            handelse = JSON.parse(text)
        } catch {
            return
        }

        if (handelse?.typ === "starta") {
            this.starta(spelare, handelse)
        } else if (handelse?.typ === "gissa") {
            this.gissa(spelare, handelse)
        } else if (handelse?.typ === "byt") {
            this.bytFlagga(spelare)
        } else if (handelse?.typ === "lobby") {
            this.tillLobbyn(spelare)
        }
    }

    tillLobbyn(spelare) {
        if (spelare === this.spelare[0] && this.fas === "slut") {
            this.fas = "lobby"
            this.berattaForAlla()
        }
    }

    hande(typ, spelare, text) {
        this.handelse = { nr: this.handelse.nr + 1, typ: typ, id: spelare.id, text: text }
    }

    starta(spelare, val) {
        // Bara den som kom först får starta, och det krävs minst två
        if (spelare !== this.spelare[0] || this.fas === "spel" || this.spelare.length < 2) {
            return
        }

        this.lage = val.lage === "gemensam" ? "gemensam" : "egen"
        this.startliv = [1, 2, 3, 5].includes(val.liv) ? val.liv : 3

        for (const s of this.spelare) {
            s.liv = this.startliv
            s.plats = 0
            s.ratt = 0
        }

        // Värdens webbläsare minns vilka flaggor som visats, så att
        // ett nytt rum fortsätter där det förra slutade
        if (this.kortlek === null) {
            const sedda = Array.isArray(val.visade) ? val.visade : []
            this.visade = lander.map((l) => l.kod).filter((kod) => sedda.includes(kod))
            this.kortlek = blanda(lander.filter((l) => !this.visade.includes(l.kod)))
        }

        this.varv = 0
        this.turerIVarvet = 0
        this.fas = "spel"
        this.vaknar = 0
        this.kvarAvBomben = 0
        this.paus = false
        clearTimeout(this.pausKlocka)
        clearTimeout(this.stangning)

        this.turId = this.spelare[Math.floor(Math.random() * this.spelare.length)].id
        this.nyFlagga()
        this.berattaForAlla()
    }

    gissa(spelare, handelse) {
        // Bara den som har Atlas får svara
        if (this.fas !== "spel" || this.paus || this.byter || spelare.id !== this.turId) {
            return
        }

        const gissning = String(handelse.text || "").trim().slice(0, 40)
        if (gissning === "") {
            return
        }

        if (arRatt(gissning, this.land)) {
            spelare.ratt = spelare.ratt + 1
            this.hande("ratt", spelare, this.land.namn)

            // Kasta Atlas till nästa
            this.turId = this.nastaSpelare().id
            this.pausa(PAUS_KAST, () => this.nyFlagga())
        } else {
            this.hande("fel", spelare, gissning)
        }

        this.berattaForAlla()
    }

    // Kan man inte flaggan får man byta den, men bomben tickar vidare
    // medan man väntar. Med egen tid är turerna så korta att det inte behövs.
    bytFlagga(spelare) {
        const farByta = this.fas === "spel" && this.lage === "gemensam" && !this.paus && !this.byter
        if (!farByta || spelare.id !== this.turId) {
            return
        }

        this.byter = true
        this.hande("byt", spelare, this.land.namn)

        this.bytesKlocka = setTimeout(() => {
            this.byter = false
            this.draFlagga()
            this.berattaForAlla()
        }, BYTESTID)

        this.berattaForAlla()
    }

    avbrytByte() {
        clearTimeout(this.bytesKlocka)
        this.byter = false
    }

    // --- Turer och tid ---

    draFlagga() {
        if (this.kortlek.length === 0) {
            this.blandaOm()
        }
        this.land = this.kortlek.pop()
        this.visade.push(this.land.kod)
    }

    nyFlagga() {
        this.draFlagga()
        this.raknaTur()

        // Egen: ny tid varje tur. Gemensam: samma tid tickar vidare
        // tills Atlas har vaknat, och först då börjar en ny.
        if (this.lage === "egen") {
            this.stallKlockan(this.turtid())
        } else if (this.kvarAvBomben > 0) {
            this.stallKlockan(this.kvarAvBomben)
        } else {
            // Bomben krymper lika mycket som turerna gör i läget "egen"
            const krympning = this.turtid() / TIDER[0]
            this.stallKlockan(krympning * (KORTASTE_BOMB + Math.random() * (LANGSTA_BOMB - KORTASTE_BOMB)))
        }
    }

    // Alla flaggor har visats. Börja om, men lägg de som nyss visades
    // underst så att ingen kommer tillbaka direkt.
    blandaOm() {
        const nyss = this.visade.slice(-NYSS_VISADE)
        const vantar = lander.filter((l) => nyss.includes(l.kod))
        const resten = lander.filter((l) => !nyss.includes(l.kod))

        this.kortlek = [...blanda(vantar), ...blanda(resten)]    // pop() tar från slutet
        this.visade = []
    }

    // Ett varv är klart när lika många turer spelats som det finns levande
    raknaTur() {
        if (this.turerIVarvet >= this.levande().length) {
            this.varv = this.varv + 1
            this.turerIVarvet = 0
        }
        this.turerIVarvet = this.turerIVarvet + 1
    }

    turtid() {
        const steg = Math.floor(this.varv / VARV_PER_TID)
        return TIDER[Math.min(steg, TIDER.length - 1)]
    }

    // Stanna klockan en liten stund och gör sedan något
    pausa(millisekunder, sedan) {
        if (!this.paus) {
            this.kvarAvBomben = Math.max(0, (this.vaknar - Date.now()) / 1000)
        }

        this.paus = true
        this.avbrytByte()
        clearTimeout(this.klocka)
        clearTimeout(this.pausKlocka)

        this.pausKlocka = setTimeout(() => {
            this.paus = false
            sedan()
            this.berattaForAlla()
        }, millisekunder)
    }

    stallKlockan(sekunder) {
        clearTimeout(this.klocka)
        this.vaknar = Date.now() + sekunder * 1000
        this.klocka = setTimeout(() => this.atlasVaknar(), sekunder * 1000)
    }

    atlasVaknar() {
        const forlorare = this.spelare.find((s) => s.id === this.turId)
        if (this.fas !== "spel" || !forlorare) {
            return
        }

        forlorare.liv = forlorare.liv - 1
        this.vaknar = 0
        this.hande("vaknade", forlorare, this.land.namn)

        if (forlorare.liv === 0) {
            forlorare.plats = this.levande().length + 1
        }

        this.pausa(PAUS_VAKEN, () => {
            if (this.levande().length <= 1) {
                this.avslutaSpel()
            } else {
                this.turId = this.nastaSpelare().id
                this.nyFlagga()
            }
        })

        this.berattaForAlla()
    }

    levande() {
        return this.spelare.filter((s) => s.liv > 0)
    }

    // Gå runt bordet från den som har Atlas till nästa som har liv kvar
    nastaSpelare() {
        const start = this.spelare.findIndex((s) => s.id === this.turId)

        for (let steg = 1; steg <= this.spelare.length; steg++) {
            const s = this.spelare[(start + steg) % this.spelare.length]
            if (s.liv > 0) {
                return s
            }
        }
    }

    avslutaSpel() {
        clearTimeout(this.klocka)
        clearTimeout(this.pausKlocka)
        this.avbrytByte()
        this.paus = false
        this.fas = "slut"
        this.turId = null

        const vinnare = this.levande()[0]
        if (vinnare) {
            vinnare.plats = 1
        }

        this.vantaPaSpel()
    }

    // Stäng rummet om ingen startar på länge, så att det inte
    // äter av gratisgränsen när någon glömt en flik öppen
    vantaPaSpel() {
        if (this.fas === "spel") {
            return
        }

        clearTimeout(this.stangning)
        this.stangning = setTimeout(() => {
            for (const s of [...this.spelare]) {
                s.uppkoppling.send(JSON.stringify({ typ: "stopp", text: "Rummet stängdes eftersom ingen spelade." }))
                s.uppkoppling.close(1000, "tyst")
                this.lamna(s)
            }
        }, MINUTER_UTAN_SPEL * 60 * 1000)
    }

    // --- Berätta för skärmarna ---

    berattaForAlla() {
        const spelas = this.fas === "spel"

        for (const mottagare of [...this.spelare]) {
            const lage = {
                typ: "lage",
                fas: this.fas,
                lage: this.lage,
                startliv: this.startliv,
                dittId: mottagare.id,
                vardId: this.spelare[0].id,
                turId: this.turId,
                paus: this.paus,
                byter: this.byter,
                flagga: spelas ? `flaggor/${this.land.kod}.svg` : null,
                // I läget "gemensam" är tiden hemlig
                tidKvar: spelas && !this.paus && this.lage === "egen" ? this.vaknar - Date.now() : null,
                tidTotalt: this.turtid() * 1000,
                visade: this.visade,
                handelse: this.handelse,
                spelare: this.spelare.map((s) => ({
                    id: s.id,
                    namn: s.namn,
                    figur: s.figur,
                    liv: s.liv,
                    plats: s.plats,
                    ratt: s.ratt
                }))
            }

            try {
                mottagare.uppkoppling.send(JSON.stringify(lage))
            } catch {
                // Skärmen har försvunnit. "close" städar bort spelaren.
            }
        }
    }
}

function blanda(lista) {
    const kopia = [...lista]

    for (let i = kopia.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        const sparad = kopia[i]
        kopia[i] = kopia[j]
        kopia[j] = sparad
    }

    return kopia
}
