// Ett spelrum. Servern bestämmer allt: vems tur det är, vilken flagga,
// hur mycket tid som är kvar och vem som tappar liv.

import { lander } from "./lander.js"

const MAX_SPELARE = 8
const SEKUNDER_PER_TUR = 10       // läget "egen"
const KORTASTE_BOMB = 15          // läget "gemensam": Atlas vaknar någon gång
const LANGSTA_BOMB = 35           // mellan de här två, och ingen vet när
const MINUTER_UTAN_SPEL = 15      // sedan stängs ett bortglömt rum

export class Rum {
    constructor() {
        this.spelare = []         // { id, namn, liv, uppkoppling }
        this.fas = "lobby"        // "lobby", "spel" eller "slut"
        this.lage = "egen"        // "egen" eller "gemensam"
        this.startliv = 3
        this.turId = null         // id på den som har Atlas
        this.land = null
        this.kortlek = []         // blandade länder som inte visats än
        this.vaknar = 0           // klockslaget då Atlas vaknar
        this.klocka = null
        this.stangning = null
        this.meddelande = ""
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

        const onskatNamn = new URL(request.url).searchParams.get("namn") || ""
        const spelare = {
            id: crypto.randomUUID(),
            namn: this.ledigtNamn(onskatNamn),
            liv: 0,               // den som kommer mitt i ett spel får titta på
            uppkoppling: uppkoppling
        }

        this.spelare.push(spelare)
        this.meddelande = `${spelare.namn} är med!`

        uppkoppling.addEventListener("message", (event) => this.taEmot(spelare, event.data))
        uppkoppling.addEventListener("close", () => this.lamna(spelare))
        uppkoppling.addEventListener("error", () => this.lamna(spelare))

        this.vantaPaSpel()
        this.berattaForAlla()

        return new Response(null, { status: 101, webSocket: skarm })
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
        this.meddelande = `${spelare.namn} lämnade spelet.`

        if (this.spelare.length === 0) {
            clearTimeout(this.klocka)
            clearTimeout(this.stangning)
            this.fas = "lobby"
            return
        }

        if (this.fas === "spel" && this.levande().length <= 1) {
            this.avslutaSpel()
        } else if (hadeAtlas) {
            this.nyTur(nasta)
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
        }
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
        }

        this.fas = "spel"
        this.vaknar = 0
        this.meddelande = "Schh, Atlas sover..."
        clearTimeout(this.stangning)

        this.nyTur(this.spelare[Math.floor(Math.random() * this.spelare.length)])
        this.berattaForAlla()
    }

    gissa(spelare, handelse) {
        // Bara den som har Atlas får svara
        if (this.fas !== "spel" || spelare.id !== this.turId) {
            return
        }

        const gissning = String(handelse.text || "").trim().slice(0, 40)
        if (gissning === "") {
            return
        }

        const rattaSvar = [this.land.namn, ...(this.land.aven || [])].map(stada)

        if (rattaSvar.includes(stada(gissning))) {
            this.meddelande = `Rätt! ${spelare.namn} kunde ${this.land.namn}.`
            this.nyTur(this.nastaSpelare())
        } else {
            this.meddelande = `${spelare.namn} gissade ${gissning}. Fel!`
        }

        this.berattaForAlla()
    }

    // --- Turer och tid ---

    nyTur(spelare) {
        this.turId = spelare.id

        if (this.kortlek.length === 0) {
            this.kortlek = blanda(lander)
        }
        this.land = this.kortlek.pop()

        // Egen: ny tid varje tur. Gemensam: samma tid tickar vidare
        // tills Atlas har vaknat, och först då börjar en ny.
        if (this.lage === "egen") {
            this.stallKlockan(SEKUNDER_PER_TUR)
        } else if (this.vaknar === 0) {
            this.stallKlockan(KORTASTE_BOMB + Math.random() * (LANGSTA_BOMB - KORTASTE_BOMB))
        }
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

        const nasta = this.nastaSpelare()
        forlorare.liv = forlorare.liv - 1
        this.vaknar = 0
        this.meddelande = `Atlas vaknade hos ${forlorare.namn}! Det var ${this.land.namn}.`

        if (this.levande().length <= 1) {
            this.avslutaSpel()
        } else {
            this.nyTur(nasta)
        }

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
        this.fas = "slut"
        this.turId = null

        const vinnare = this.levande()[0]
        if (vinnare) {
            this.meddelande = `${this.meddelande} ${vinnare.namn} vann!`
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
                dittId: mottagare.id,
                vardId: this.spelare[0].id,
                turId: this.turId,
                flagga: spelas ? `https://flagcdn.com/w320/${this.land.kod}.png` : null,
                // I läget "gemensam" är tiden hemlig
                tidKvar: spelas && this.lage === "egen" ? this.vaknar - Date.now() : null,
                meddelande: this.meddelande,
                spelare: this.spelare.map((s) => ({ id: s.id, namn: s.namn, liv: s.liv }))
            }

            try {
                mottagare.uppkoppling.send(JSON.stringify(lage))
            } catch {
                // Skärmen har försvunnit. "close" städar bort spelaren.
            }
        }
    }
}

// "  Österrike " och "osterrike" ska räknas som samma svar
function stada(text) {
    return text
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z]/g, "")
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
