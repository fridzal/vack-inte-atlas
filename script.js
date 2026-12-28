const svar = document.getElementById("svar")
const skickaknapp = document.getElementById("skickaknapp")
const flagga = document.getElementById("flagga")
const resultat = document.getElementById("resultat")

const lander = [
    {namn: "sverige", kod: "se"},
    {namn: "norge", kod: "no"},
    {namn: "danmark", kod: "dk"},
    {namn: "finland", kod: "fi"},
    {namn: "island", kod: "is"}
]

let land

function nyFlagga() {
    const forraLand = land

    while (land === forraLand) {
        land = lander[Math.floor(Math.random() * lander.length)]
    }

    flagga.src = `https://flagcdn.com/w320/${land.kod}.png`

    svar.value = ""
}

nyFlagga()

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