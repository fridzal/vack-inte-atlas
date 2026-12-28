const svar = document.getElementById("svar")
const skickaknapp = document.getElementById("skickaknapp")
const flagga = document.getElementById("flagga")
const resultat = document.getElementById("resultat")
const tid = document.getElementById("tid")
const livText = document.getElementById("liv")
const igenknapp = document.getElementById("igenknapp")

const lander = [
    {namn: "sverige", kod: "se"},
    {namn: "norge", kod: "no"},
    {namn: "danmark", kod: "dk"},
    {namn: "finland", kod: "fi"},
    {namn: "island", kod: "is"}
]

let land

let sekunder = 10

let liv = 3

let spelSlut = false

function nyFlagga() {
    const forraLand = land

    while (land === forraLand) {
        land = lander[Math.floor(Math.random() * lander.length)]
    }

    flagga.src = `https://flagcdn.com/w320/${land.kod}.png`

    svar.value = ""

    sekunder = 10

    tid.textContent = sekunder

    livText.textContent = `Liv: ${liv}`
}

function avslutaSpel() {
    spelSlut = true
    livText.textContent = `Liv: ${liv}`
    resultat.textContent = "Spelet är slut! Atlas är klarvaken."

    svar.disabled = true
    skickaknapp.disabled = true
    igenknapp.hidden = false
}

function borjaOm() {
    spelSlut = false
    liv = 3
    resultat.textContent = ""

    svar.disabled = false
    skickaknapp.disabled = false
    igenknapp.hidden = true

    nyFlagga()
    svar.focus()
}

nyFlagga()

igenknapp.addEventListener("click", borjaOm)

svar.addEventListener("keydown", function (event) {
    if (event.key === "Enter") {
        skickaknapp.click()
    }
})

skickaknapp.addEventListener("click", function () {
    const gissning = svar.value.trim().toLowerCase()

    if (gissning === land.namn) {
        resultat.textContent = "Rätt!"
        nyFlagga()
    } else {
        resultat.textContent = "Fel!"
    }
});

setInterval(function () {
    if (spelSlut) {
        return
    }

    sekunder = sekunder - 1

    if (sekunder === 0) {
        liv = liv - 1

        if (liv === 0) {
            avslutaSpel()
        } else {
            resultat.textContent = "Atlas vaknade!"
            nyFlagga()
        }
    }

    tid.textContent = sekunder
}, 1000)