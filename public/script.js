// Den här filen visar bara spelet. Servern bestämmer vad som händer.

const hamta = (id) => document.getElementById(id)

const start = hamta("start")
const kodkort = hamta("kodkort")
const kodrubrik = hamta("kodrubrik")
const skapakort = hamta("skapakort")
const sovkatt = hamta("sovkatt")
const rumslista = hamta("rumslista")
const hjalp = hamta("hjalp")
const lamnaruta = hamta("lamnaruta")
const namn = hamta("namn")
const kod = hamta("kod")
const ingang = hamta("ingang")
const fel = hamta("fel")

const rummet = hamta("rummet")
const lankknapp = hamta("lankknapp")
const scen = hamta("scen")
const flaggram = hamta("flaggram")
const flagga = hamta("flagga")
const facit = hamta("facit")
const matta = hamta("matta")
const eld = hamta("eld")
const figurer = hamta("figurer")
const atlas = hamta("atlas")
const stubin = hamta("stubin")
const rep = hamta("rep")
const tid = hamta("tid")
const svarsform = hamta("svarsform")
const svar = hamta("svar")
const skickaknapp = hamta("skickaknapp")
const bytknapp = hamta("bytknapp")
const installningar = hamta("installningar")
const lage = hamta("lage")
const antalLiv = hamta("antalLiv")
const startknapp = hamta("startknapp")
const bjudknapp = hamta("bjudknapp")
const vantar = hamta("vantar")

const slut = hamta("slut")
const vinnarnamn = hamta("vinnarnamn")
const vinnare = hamta("vinnare")
const vinnarfigur = hamta("vinnarfigur")
const placeringar = hamta("placeringar")
const slutknappar = hamta("slutknappar")
const igenknapp = hamta("igenknapp")
const andraknapp = hamta("andraknapp")
const upplasning = hamta("upplasning")

const lugnt = matchMedia("(prefers-reduced-motion: reduce)")

let server              // uppkopplingen till servern
let rumskod = ""
let laget = null        // det senaste servern berättade
let vaknar = null       // klockslaget då Atlas vaknar (null = hemligt eller paus)
let senasteNr = null    // numret på den senaste händelsen vi visat
let kattHos = null      // id på den som håller Atlas på skärmen

// Kom man hit via en länk står rumskoden redan i adressen: ?rum=ABCD
kod.value = new URLSearchParams(location.search).get("rum")?.toUpperCase() || ""

function visaInbjudan() {
    const inbjuden = kod.value !== ""
    kodrubrik.textContent = inbjuden ? `Du är bjuden till ${kod.value}` : "Har du en kod?"
    start.classList.toggle("inbjuden", inbjuden)
}

visaInbjudan()

// Hämta bilderna i förväg, så att Atlas inte blinkar när han byter min
for (const min of ["ora", "oga", "klos"]) {
    new Image().src = `bilder/atlas-${min}.png`
}

// --- Gå in i ett rum ---

kodkort.addEventListener("submit", function (event) {
    event.preventDefault()    // annars laddas sidan om
    const skriven = kod.value.trim().toUpperCase()

    if (!/^[A-Z]{4}$/.test(skriven)) {
        fel.textContent = "En rumskod är fyra bokstäver."
        kod.focus()
    } else if (harNamn()) {
        gaIn(skriven)
    }
})

skapakort.addEventListener("submit", function (event) {
    event.preventDefault()

    if (harNamn()) {
        // Ta med valen in i rummet. Där går de att ändra innan man startar.
        lage.value = skapakort.elements.tid.value
        antalLiv.value = skapakort.elements.liv.value
        gaIn(nyRumskod())
    }
})

function harNamn() {
    if (namn.value.trim() === "") {
        fel.textContent = "Skriv ditt namn först."
        namn.focus()
        return false
    }

    fel.textContent = ""
    spara("namn", namn.value.trim())
    return true
}

function valdFigur() {
    return document.querySelector("#figurval input:checked").value
}

// Kom ihåg namn och figur till nästa gång. Vissa webbläsare
// stoppar det, och då får man skriva dem igen.
function spara(vad, varde) {
    try {
        localStorage.setItem(vad, varde)
    } catch {}
}

function minns(vad) {
    try {
        return localStorage.getItem(vad)
    } catch {
        return null
    }
}

namn.value = minns("namn") || ""
for (const val of document.querySelectorAll("#figurval input")) {
    val.checked = val.checked || val.value === minns("figur")
    val.addEventListener("change", () => spara("figur", val.value))
}

// Ta bort felet så fort man börjar rätta det
start.addEventListener("input", () => fel.textContent = "")

hamta("hjalpknapp").addEventListener("click", () => hjalp.showModal())

// Atlas byter sovställning ibland
const sovstallningar = ["boll", "rygg", "drommer"]
let stallning = 0

setInterval(function () {
    if (!start.hidden) {
        stallning = (stallning + 1) % sovstallningar.length
        sovkatt.src = `bilder/atlas-${sovstallningar[stallning]}.png`
    }
}, 7000)

// --- Öppna rum (mall) ---

// Påhittade exempel. När servern kan lista öppna rum byts de mot riktiga,
// och då ska knapparna anropa gaIn(rum.kod).
const exempelrum = [
    { kod: "TASS", vard: "Exempel", antal: 2, max: 8, spelas: false },
    { kod: "MJAU", vard: "Exempel", antal: 5, max: 8, spelas: false },
    { kod: "KLOR", vard: "Exempel", antal: 4, max: 8, spelas: true },
    { kod: "SNRK", vard: "Exempel", antal: 8, max: 8, spelas: false }
]

function visaOppnaRum(lista) {
    rumslista.textContent = ""

    for (const rum of lista) {
        const rad = document.createElement("li")
        const rumkod = document.createElement("strong")
        const info = document.createElement("span")
        const knapp = document.createElement("button")
        const fullt = rum.antal >= rum.max

        rumkod.textContent = rum.kod
        info.textContent = `${rum.vard}, ${rum.antal} av ${rum.max}`
        knapp.type = "button"
        knapp.disabled = true
        knapp.textContent = fullt ? "Fullt" : rum.spelas ? "Spelar" : "Gå med"

        rad.append(rumkod, info, knapp)
        rumslista.append(rad)
    }
}

visaOppnaRum(exempelrum)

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
    let stopptext = ""

    server?.close()
    const denna = new WebSocket(`${protokoll}://${location.host}/rum/${rum}?namn=${ditt}&figur=${valdFigur()}`)
    server = denna

    denna.addEventListener("open", function () {
        if (server === denna) {
            rumskod = rum
            kod.value = rum
            lankknapp.textContent = `Rum ${rum}`
            history.replaceState(null, "", `?rum=${rum}`)
        }
    })

    // Har man lämnat rummet är server inte längre denna. Då struntar vi
    // i det sista som kommer från det gamla rummet.
    denna.addEventListener("message", function (event) {
        const handelse = JSON.parse(event.data)

        if (server !== denna) {
            return
        }

        if (handelse.typ === "lage") {
            visa(handelse)
        } else if (handelse.typ === "stopp") {
            stopptext = handelse.text
        }
    })

    denna.addEventListener("close", function () {
        if (server === denna) {
            server = null
            tillStugan()
            fel.textContent = stopptext || "Tappade kontakten med rummet. Gå in igen."
        }
    })
}

function tillStugan() {
    lamnaruta.close()
    start.hidden = false
    rummet.hidden = true
    slut.hidden = true
    laget = null
    vaknar = null
    senasteNr = null
    kattHos = null
    figurer.textContent = ""
    visaInbjudan()
    placeraStart()
}

// --- Lämna rummet ---

function lamna() {
    const gammal = server
    server = null
    gammal?.close()

    // Glöm koden, annars ser det ut som att man är bjuden dit igen
    kod.value = ""
    history.replaceState(null, "", location.pathname)
    tillStugan()
    fel.textContent = ""
}

// Mitt i ett spel frågar vi först, så att ingen råkar åka ut
hamta("lamnaknapp").addEventListener("click", function () {
    const jagSpelar = laget?.spelare.some((s) => s.id === laget.dittId && s.liv > 0)

    if (laget?.fas === "spel" && jagSpelar) {
        lamnaruta.showModal()
    } else {
        lamna()
    }
})

hamta("stannaknapp").addEventListener("click", () => lamnaruta.close())
hamta("lamnaandaknapp").addEventListener("click", lamna)
hamta("gahemknapp").addEventListener("click", lamna)

async function kopieraLank(knapp) {
    const text = knapp.textContent

    try {
        await navigator.clipboard.writeText(location.href)
        knapp.textContent = "Kopierad!"
    } catch {
        // Utan https går det inte att kopiera. Visa länken i stället.
        prompt("Kopiera länken:", location.href)
        return
    }

    knapp.disabled = true
    setTimeout(function () {
        knapp.textContent = text
        knapp.disabled = false
    }, 1500)
}

lankknapp.addEventListener("click", () => kopieraLank(lankknapp))
bjudknapp.addEventListener("click", () => kopieraLank(bjudknapp))

// --- Skicka saker till servern ---

function skicka(handelse) {
    server.send(JSON.stringify(handelse))
}

function starta() {
    skicka({ typ: "starta", lage: lage.value, liv: Number(antalLiv.value), visade: visadeFlaggor() })
}

// Flaggorna som redan visats, så att nästa rum inte börjar om med samma
function visadeFlaggor() {
    return (minns("visade") || "").split(",")
}

installningar.addEventListener("submit", function (event) {
    event.preventDefault()
    starta()
})

igenknapp.addEventListener("click", starta)

andraknapp.addEventListener("click", function () {
    skicka({ typ: "lobby" })
})

svarsform.addEventListener("submit", function (event) {
    event.preventDefault()

    if (!svarsform.classList.contains("inteMinTur")) {
        skicka({ typ: "gissa", text: svar.value })
        svar.value = ""
    }
})

// Låt markören stå kvar i fältet när man trycker på knappen
skickaknapp.addEventListener("pointerdown", (event) => event.preventDefault())
bytknapp.addEventListener("pointerdown", (event) => event.preventDefault())

bytknapp.addEventListener("click", function () {
    skicka({ typ: "byt" })
    svar.value = ""
    svar.focus({ preventScroll: true })
})

// --- Visa det servern berättar ---

function visa(l) {
    const forra = laget
    laget = l

    const spelas = l.fas === "spel"
    const jagArVard = l.dittId === l.vardId
    const minTur = spelas && !l.paus && l.turId === l.dittId

    // Tog spelet slut medan man funderade på att lämna finns inget att fråga om
    if (l.fas !== "spel") {
        lamnaruta.close()
    }

    start.hidden = true
    rummet.hidden = l.fas === "slut"
    slut.hidden = l.fas !== "slut"
    rummet.classList.toggle("spelas", spelas)

    installningar.hidden = spelas || !jagArVard

    // Ensam i rummet: då går det inte att starta, bara att bjuda in
    startknapp.hidden = l.spelare.length < 2
    bjudknapp.hidden = l.spelare.length >= 2
    vantar.hidden = spelas || jagArVard
    vantar.textContent = `Väntar på ${l.spelare[0].namn}`

    flaggram.hidden = !spelas
    stubin.hidden = !spelas
    svarsform.hidden = !spelas

    // Fältet låses aldrig helt, för då fälls mobilens tangentbord ihop
    svarsform.classList.toggle("inteMinTur", !minTur || l.byter)
    skickaknapp.disabled = bytknapp.disabled = !minTur || l.byter
    bytknapp.hidden = l.lage !== "gemensam"

    if (spelas && flagga.getAttribute("src") !== l.flagga) {
        flagga.src = l.flagga
        spara("visade", l.visade.join(","))
    }

    vaknar = l.tidKvar === null ? null : Date.now() + l.tidKvar

    visaFigurer(l)
    placera()

    // Första gången vi får veta något: spela inte upp gamla händelser
    if (senasteNr !== null && l.handelse.nr !== senasteNr) {
        spelaUpp(l.handelse)
    }
    senasteNr = l.handelse.nr

    flyttaAtlas(l)
    visaTid()

    // Precis fått turen: töm fältet och ställ markören där
    const hadeTuren = forra && forra.fas === "spel" && !forra.paus && forra.turId === forra.dittId
    if (minTur && !hadeTuren) {
        svar.value = ""
        svar.focus({ preventScroll: true })
    }

    if (l.fas === "slut" && forra?.fas !== "slut") {
        visaSlut(l)
    }
    slutknappar.hidden = !jagArVard
    igenknapp.disabled = l.spelare.length < 2
}

// --- Figurerna ---

function visaFigurer(l) {
    // Ta bort de som lämnat
    for (const ruta of [...figurer.children]) {
        if (!l.spelare.some((s) => s.id === ruta.dataset.id)) {
            ruta.remove()
        }
    }

    for (const s of l.spelare) {
        let ruta = figurFor(s.id)

        if (!ruta) {
            ruta = document.createElement("div")
            ruta.className = "figur"
            ruta.dataset.id = s.id
            ruta.innerHTML = `<div class="skylt"><b></b><span class="hjartan"></span></div><img alt="">`
            ruta.querySelector("b").textContent = s.namn
            ruta.querySelector("img").src = `bilder/figur-${s.figur}.webp`
            figurer.append(ruta)
        }

        const spelas = l.fas === "spel"
        ruta.classList.toggle("du", s.id === l.dittId)
        ruta.classList.toggle("harTuren", spelas && s.id === l.turId)
        ruta.classList.toggle("ute", spelas && s.liv === 0)
        visaHjartan(ruta.querySelector(".hjartan"), spelas ? s.liv : 0, spelas ? l.startliv : 0)
    }
}

function figurFor(id) {
    return [...figurer.children].find((ruta) => ruta.dataset.id === id)
}

function visaHjartan(plats, liv, max) {
    plats.textContent = ""
    plats.hidden = max === 0
    plats.setAttribute("role", "img")
    plats.setAttribute("aria-label", `${liv} liv`)

    for (let i = 0; i < max; i++) {
        const hjarta = document.createElement("i")
        hjarta.classList.toggle("tomt", i >= liv)
        plats.append(hjarta)
    }
}

// Räkna ut var alla ska sitta: i en ring runt mitten. Ringen är en
// ellips, så att det ser ut som att man tittar på den snett uppifrån.
let platser = {}    // id -> { x, y, storlek, lager }, där y är golvet de sitter på
let mitten = { x: 0, y: 0 }

function placera() {
    if (!laget || rummet.hidden) {
        return
    }

    const bredd = scen.clientWidth
    const hojd = scen.clientHeight
    const antal = laget.spelare.length
    const spelas = laget.fas === "spel"
    const skylt = 44                                  // höjden på namnskylten
    const tak = spelas ? flaggram.offsetHeight + 8 : hojd * 0.12
    const plats = hojd - tak - 8                      // så mycket får ringen ta

    // Fler spelare = mindre figurer och djupare ring
    const djup = antal <= 2 ? 0.1 : antal <= 4 ? 0.5 : 0.75
    const perBredd = antal <= 2 ? 2.3 : antal <= 5 ? 3.2 : 4.2
    const storlek = Math.max(56, Math.min((plats - skylt) / (1 + djup), bredd / perBredd, 230))

    // I väntrummet ska mattans kant få plats nedanför den som sitter längst fram
    const mattkant = spelas ? 0 : storlek * 0.24
    const rx = Math.min(bredd / 2 - storlek * 0.42, storlek * (antal <= 2 ? 1.25 : 2.3))
    const ry = Math.min((plats - skylt - storlek - mattkant) / 2, spelas ? Infinity : rx * 0.5)
    mitten = { x: bredd / 2, y: hojd - 8 - ry - mattkant }

    // Du sitter alltid längst fram (eller till vänster om ni är två).
    // Jämnt antal vrids lite, så att ingen hamnar rakt bakom någon annan.
    const du = laget.spelare.findIndex((s) => s.id === laget.dittId)
    let vridning = antal % 2 === 0 ? 90 + 90 / antal : 90

    if (antal === 1) {
        vridning = 270
    } else if (antal === 2) {
        vridning = 180
    } else if (!spelas) {
        vridning = 90 + 180 / antal    // lämna en lucka framför Atlas
    }

    platser = {}
    laget.spelare.forEach(function (s, i) {
        const varv = (i - du + antal) % antal
        const vinkel = (vridning + (varv * 360) / antal) * (Math.PI / 180)
        const langstBort = (1 - Math.sin(vinkel)) / 2          // 0 = fram, 1 = bak
        const x = mitten.x + Math.cos(vinkel) * rx
        const y = mitten.y + Math.sin(vinkel) * ry
        const ruta = figurFor(s.id)

        platser[s.id] = {
            x: x,
            y: y,
            storlek: storlek * (1 - langstBort * 0.14),
            // Den som har Atlas syns alltid, även om någon sitter framför
            lager: spelas && s.id === laget.turId ? 5000 : Math.round(y) * 2
        }

        ruta.style.left = `${x}px`
        ruta.style.bottom = `${hojd - y}px`
        ruta.style.zIndex = platser[s.id].lager
        ruta.style.setProperty("--figur", `${platser[s.id].storlek}px`)
    })

    // Så brett får ett namn vara utan att krocka med grannen
    const granne = antal <= 2 ? 150 : (bredd / Math.ceil(antal / 2 + 0.5)) * 0.95
    const kant = 2 * (bredd / 2 - rx) - 8
    scen.style.setProperty("--skylt", `${Math.max(60, Math.min(granne, kant))}px`)

    // Mattan täcker hela ringen med lite marginal
    const mattaBredd = Math.max(rx * 2 + storlek * 1.1, 300)
    const mattaHojd = Math.max((ry + mattkant) * 2, mattaBredd * 0.24)
    matta.style.left = eld.style.left = `${mitten.x}px`
    matta.style.top = eld.style.top = `${mitten.y}px`
    matta.style.width = `${mattaBredd}px`
    matta.style.height = `${mattaHojd}px`
    eld.style.width = `${storlek * 0.62}px`
    eld.style.zIndex = Math.round(mitten.y) * 2 - 1

    // Golvet börjar alltid strax bakom mattan eller den som sitter längst bort
    const bakkant = spelas ? mitten.y - ry - storlek * 0.3 : mitten.y - mattaHojd / 2 - 14
    stallBakgrund(rummet, bakkant, rummet.clientHeight)

    stallAtlas()
}

// Bakgrundsbilderna har sin golvlinje 47 % ner. Här skalas och flyttas
// bilden så att linjen hamnar där vi vill, och bilden ändå täcker allt.
const GOLVLINJE = 0.47
const BILDFORM = 1600 / 1000

function stallBakgrund(element, golv, hojd) {
    const bildHojd = Math.max(
        element.clientWidth / BILDFORM,
        golv / GOLVLINJE,
        (hojd - golv) / (1 - GOLVLINJE)
    )

    element.style.backgroundSize = `${bildHojd * BILDFORM}px ${bildHojd}px`
    element.style.backgroundPosition = `50% ${golv - bildHojd * GOLVLINJE}px`
}

// Startsidan: golvet börjar strax bakom mattan som Atlas sover på
function placeraStart() {
    if (!start.hidden) {
        const matta = document.querySelector("#sovplats .matta").getBoundingClientRect()
        const golv = matta.top - start.getBoundingClientRect().top - 16
        stallBakgrund(start, golv, Math.min(start.clientHeight, window.innerHeight))
    }
}

// --- Atlas ---

function atlasPlats(id) {
    const p = platser[id]

    if (!p) {
        // I väntrummet sover han mitt på mattan. Punkten är där han nuddar
        // golvet, så den ligger lite nedanför mittpunkten.
        const bredd = Math.min(230, scen.clientWidth * 0.42)
        return { x: mitten.x, y: mitten.y + bredd * 0.16, bredd: bredd, lager: Math.round(mitten.y) * 2 + 1 }
    }

    // I knät: ovanpå benen, och ett lager framför den som håller
    return { x: p.x, y: p.y - p.storlek * 0.05, bredd: p.storlek * 0.7, lager: p.lager + 1 }
}

function stallAtlas() {
    const p = atlasPlats(kattHos)
    atlas.style.left = `${p.x}px`
    atlas.style.top = `${p.y}px`
    atlas.style.width = `${p.bredd}px`
    atlas.style.zIndex = p.lager
}

function flyttaAtlas(l) {
    const hos = l.fas === "spel" ? l.turId : null
    if (hos === kattHos) {
        return
    }

    const ruta = atlas.getBoundingClientRect()
    const rumRuta = scen.getBoundingClientRect()
    const fran = { x: ruta.left + ruta.width / 2 - rumRuta.left, y: ruta.bottom - rumRuta.top }
    kattHos = hos
    stallAtlas()
    const till = atlasPlats(kattHos)

    if (lugnt.matches || rummet.hidden || ruta.width === 0) {
        return
    }

    // Kastet: upp i en båge, ett varv runt och ner i nästa knä
    const dx = fran.x - till.x
    const dy = fran.y - till.y
    const topp = Math.min(dy, 0) - scen.clientHeight * 0.3
    const varv = dx > 0 ? -360 : 360
    const lage = (x, y, grader) => `translate(-50%, -100%) translate(${x}px, ${y}px) rotate(${grader}deg)`

    atlas.animate([
        { transform: lage(dx, dy, 0), zIndex: 9999, easing: "cubic-bezier(.2,.7,.5,1)" },
        { transform: lage(dx / 2, topp, varv / 2), zIndex: 9999, easing: "cubic-bezier(.5,0,.8,.3)" },
        { transform: lage(0, 0, varv), zIndex: 9999 }
    ], { duration: 700 })
}

function visaMin() {
    let min = "drommer"

    if (laget?.fas === "spel") {
        const kvar = vaknar === null ? null : (vaknar - Date.now()) / 1000

        if (laget.paus && laget.handelse.typ === "vaknade") {
            min = "klos"
        } else if (kvar !== null && kvar <= 3) {
            min = "oga"
        } else if (kvar !== null && kvar <= 6) {
            min = "ora"
        }
    }

    // Byt bara bild när den faktiskt ska bli en annan
    if (atlas.dataset.min !== min) {
        atlas.dataset.min = min
        atlas.src = `bilder/atlas-${min}.png`
    }
}

// --- Rätt, fel och klös ---

function spelaUpp(handelse) {
    const ruta = figurFor(handelse.id)
    if (!ruta) {
        return
    }

    if (handelse.typ === "vaknade") {
        facit.textContent = handelse.text
        upplasning.textContent = `Atlas vaknade. Det var ${handelse.text}.`
        spelaKlass(scen, "skakar")
        spelaKlass(ruta, "klost")
    } else if (handelse.typ === "byt") {
        facit.textContent = handelse.text
        upplasning.textContent = `Byter flagga. Det var ${handelse.text}.`
    } else {
        const ratt = handelse.typ === "ratt"
        const bubbla = document.createElement("div")
        bubbla.className = ratt ? "bubbla ratt" : "bubbla"
        bubbla.textContent = handelse.text

        ruta.querySelector(".bubbla")?.remove()
        ruta.append(bubbla)
        setTimeout(() => bubbla.remove(), 1300)

        upplasning.textContent = `${ratt ? "Rätt" : "Fel"}: ${handelse.text}`
        if (!ratt) {
            spelaKlass(ruta, "nej")
        }
    }
}

// Sätt på en CSS-animation, även om samma nyss spelades
function spelaKlass(element, klass) {
    element.classList.remove(klass)
    void element.offsetWidth    // får webbläsaren att börja om
    element.classList.add(klass)
}

// --- Stubinen ---

function visaTid() {
    visaMin()

    if (laget?.fas !== "spel") {
        return
    }

    if (!laget.paus && !laget.byter) {
        facit.textContent = ""
    }

    stubin.classList.toggle("hemlig", laget.lage === "gemensam")

    if (vaknar === null) {
        // Vid paus står stubinen still. Är tiden hemlig syns inget slut.
        if (laget.lage === "gemensam" || laget.handelse.typ !== "vaknade") {
            rep.style.width = "100%"
        } else {
            rep.style.width = "0%"
        }
        tid.textContent = ""
        stubin.dataset.brattom = ""
        return
    }

    const kvar = Math.max(0, vaknar - Date.now())
    const sekunder = Math.ceil(kvar / 1000)

    rep.style.width = `${(kvar / laget.tidTotalt) * 100}%`
    tid.textContent = sekunder
    stubin.dataset.brattom = sekunder <= 3 ? "mycket" : sekunder <= 6 ? "lite" : ""
}

setInterval(visaTid, 50)

// --- Slutskärmen ---

function visaSlut(l) {
    const vann = l.spelare.find((s) => s.plats === 1)

    vinnare.hidden = !vann
    if (vann) {
        vinnarnamn.textContent = vann.id === l.dittId ? "Du vann!" : `${vann.namn} vann!`
        vinnarfigur.src = `bilder/figur-${vann.figur}.webp`
        upplasning.textContent = vinnarnamn.textContent
    } else {
        vinnarnamn.textContent = "Slut!"
    }

    placeringar.textContent = ""
    const medIListan = l.spelare.filter((s) => s.plats > 0).sort((a, b) => a.plats - b.plats)

    for (const s of medIListan) {
        const rad = document.createElement("li")
        const bild = document.createElement("img")
        const vem = document.createElement("b")
        const antal = document.createElement("span")

        rad.value = s.plats
        rad.classList.toggle("du", s.id === l.dittId)
        bild.src = `bilder/figur-${s.figur}.webp`
        bild.alt = ""
        vem.textContent = s.namn
        antal.textContent = `${s.ratt} rätt`

        rad.append(bild, vem, antal)
        placeringar.append(rad)
    }
}

// --- Anpassa efter skärmen ---

// På mobilen krymper skärmen när tangentbordet kommer upp. Då ska
// rummet krympa med, så att både flaggan och figurerna syns.
function anpassa() {
    const hojd = window.visualViewport ? window.visualViewport.height : window.innerHeight
    document.documentElement.style.setProperty("--hojd", `${hojd}px`)

    if (!rummet.hidden) {
        window.scrollTo(0, 0)
    }

    placera()
    placeraStart()
}

window.addEventListener("resize", anpassa)
window.visualViewport?.addEventListener("resize", anpassa)
window.addEventListener("load", anpassa)
document.fonts.ready.then(anpassa)    // rubriken kan ändra höjd när typsnittet kommer
anpassa()
