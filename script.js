const svar = document.getElementById("svar")
const skickaknapp = document.getElementById("skickaknapp")
const flagga = document.getElementById("flagga")
const resultat = document.getElementById("resultat")


skickaknapp.addEventListener("click", function () {
    const gissning = svar.value.trim().toLowerCase()

    if (gissning === "sverige") {
        resultat.textContent = "Rätt!"
    } else {
        resultat.textContent = "Fel!"
    }
});