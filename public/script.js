// Den här filen visar bara spelet. Servern bestämmer vad som händer.

const startsida = document.getElementById("startsida")
const namn = document.getElementById("namn")
const kod = document.getElementById("kod")
const fel = document.getElementById("fel")

const rummet = document.getElementById("rummet")
const rumskod = document.getElementById("rumskod")
const lankknapp = document.getElementById("lankknapp")
const spelarlista = document.getElementById("spelarlista")
const resultat = document.getElementById("resultat")

const installningar = document.getElementById("installningar")
const lage = document.getElementById("lage")
const antalLiv = document.getElementById("antalLiv")
const startknapp = document.getElementById("startknapp")
const vantar = document.getElementById("vantar")

const spelet = document.getElementById("spelet")
const tur = document.getElementById("tur")
const tid = document.getElementById("tid")
const flagga = document.getElementById("flagga")
const svarsform = document.getElementById("svarsform")
const svar = document.getElementById("svar")
const skickaknapp = document.getElementById("skickaknapp")

let server            // uppkopplingen till servern
let vaknar = null     // klockslaget då Atlas vaknar (null = hemligt)
let hadeAtlas = false

// Kom man hit via en länk står rumskoden redan i adressen: ?rum=ABCD
kod.value = new URLSearchParams(location.search).get("rum") || ""

// --- Gå in i ett rum ---

startsida.addEventListener("submit", function (event) {
    event.preventDefault()    // annars laddas sidan om
    fel.textContent = ""
    gaIn(kod.value.trim().toUpperCase() || nyRumskod())
})

function nyRumskod() {
    const bokstaver = "ABCDEFGHJKLMNPRSTUVXYZ"
    let ny = ""

    while (ny.length < 4) {
        ny = ny + bokstaver[Math.floor(Math.random() * bokstaver.length)]
    }

    return ny
}

function gaIn(rum) {
    const protokoll = location.protocol === "https:" ? "wss" : "ws"
    const ditt = encodeURIComponent(namn.value.trim())

    server = new WebSocket(`${protokoll}://${location.host}/rum/${rum}?namn=${ditt}`)

    server.addEventListener("open", function () {
        rumskod.textContent = rum
        history.replaceState(null, "", `?rum=${rum}`)
        kod.value = rum
        startsida.hidden = true
        rummet.hidden = false
    })

    server.addEventListener("message", function (event) {
        const handelse = JSON.parse(event.data)

        if (handelse.typ === "lage") {
            visa(handelse)
        } else if (handelse.typ === "stopp") {
            fel.textContent = handelse.text
        }
    })

    server.addEventListener("close", function () {
        startsida.hidden = false
        rummet.hidden = true
        vaknar = null
        hadeAtlas = false

        if (fel.textContent === "") {
            fel.textContent = "Tappade kontakten med rummet. Gå in igen."
        }
    })
}

lankknapp.addEventListener("click", async function () {
    await navigator.clipboard.writeText(location.href)
    lankknapp.textContent = "Kopierad!"
    setTimeout(function () {
        lankknapp.textContent = "Kopiera länk"
    }, 2000)
})

// --- Skicka saker till servern ---

function skicka(handelse) {
    server.send(JSON.stringify(handelse))
}

installningar.addEventListener("submit", function (event) {
    event.preventDefault()
    skicka({ typ: "starta", lage: lage.value, liv: Number(antalLiv.value) })
})

svarsform.addEventListener("submit", function (event) {
    event.preventDefault()
    skicka({ typ: "gissa", text: svar.value })
    svar.value = ""
})

// --- Visa det servern berättar ---

function visa(l) {
    const spelas = l.fas === "spel"
    const jagArVard = l.dittId === l.vardId
    const jagHarAtlas = l.turId === l.dittId

    resultat.textContent = l.meddelande
    visaSpelare(l)

    installningar.hidden = spelas || !jagArVard
    startknapp.disabled = l.spelare.length < 2
    startknapp.textContent = l.fas === "slut" ? "Spela igen" : "Starta"

    vantar.hidden = spelas || (jagArVard && l.spelare.length > 1)
    vantar.textContent = l.spelare.length < 2
        ? "Skicka länken till en kompis. Ni måste vara minst två."
        : "Väntar på att spelet startas."

    spelet.hidden = !spelas
    if (spelas) {
        const harTuren = l.spelare.find((s) => s.id === l.turId)

        tur.textContent = jagHarAtlas ? "Atlas sover hos dig!" : `Atlas sover hos ${harTuren.namn}`
        if (flagga.src !== l.flagga) {
            flagga.src = l.flagga
        }
        vaknar = l.tidKvar === null ? null : Date.now() + l.tidKvar

        svar.disabled = !jagHarAtlas
        skickaknapp.disabled = !jagHarAtlas

        // Precis fått Atlas: töm fältet och ställ markören där
        if (jagHarAtlas && !hadeAtlas) {
            svar.value = ""
            svar.focus()
        }
    }

    hadeAtlas = spelas && jagHarAtlas
    visaTid()
}

function visaSpelare(l) {
    spelarlista.textContent = ""

    for (const s of l.spelare) {
        const rad = document.createElement("li")
        const du = s.id === l.dittId ? " (du)" : ""
        const liv = l.fas === "lobby" ? "" : `, liv: ${s.liv}`

        rad.textContent = s.namn + du + liv
        rad.classList.toggle("harAtlas", s.id === l.turId)
        rad.classList.toggle("ute", l.fas !== "lobby" && s.liv === 0)
        spelarlista.append(rad)
    }
}

function visaTid() {
    if (vaknar === null) {
        tid.textContent = "Atlas kan vakna när som helst..."
    } else {
        tid.textContent = Math.max(0, Math.ceil((vaknar - Date.now()) / 1000))
    }
}

setInterval(visaTid, 200)
