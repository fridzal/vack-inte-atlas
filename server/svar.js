// Rättar svaren. Små stavfel går bra: "Sverge" och "Svrgie" är Sverige.

import { lander, andraLander } from "./lander.js"

// Alla namn i världen, och vilket land i spelet de hör till (null = inget)
const allaNamn = [
    ...lander.flatMap((land) => svarFor(land).map((namn) => ({ namn: namn, land: land }))),
    ...andraLander.map((namn) => ({ namn: stada(namn), land: null }))
]

export function arRatt(gissning, land) {
    const svar = stada(gissning)
    const avstand = Math.min(...svarFor(land).map((namn) => godkantAvstand(svar, namn)))

    if (avstand === Infinity) {
        return false
    }

    // Ligger svaret närmare ett annat land är det nog det man menade.
    // Då är "Irland" fel på Islands flagga, fast bara en bokstav skiljer.
    return !allaNamn.some((annat) => annat.land !== land && stavfel(svar, annat.namn) < avstand)
}

function svarFor(land) {
    return [land.namn, ...(land.aven || [])].map(stada)
}

// Hur många stavfel det är, eller Infinity om de är för många.
// Korta namn tål färre fel än långa.
function godkantAvstand(svar, namn) {
    const tillatna = namn.length <= 3 ? 0 : namn.length <= 5 ? 1 : 2
    const antal = stavfel(svar, namn)
    return antal <= tillatna ? antal : Infinity
}

// Räkna hur många ändringar som krävs för att göra om a till b.
// En ändring är en bokstav som saknas, är för mycket, är fel,
// eller två bokstäver bredvid varandra som bytt plats.
function stavfel(a, b) {
    const steg = Array.from({ length: a.length + 1 }, (_, i) => [i])
    for (let j = 0; j <= b.length; j++) {
        steg[0][j] = j
    }

    for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
            const lika = a[i - 1] === b[j - 1]

            steg[i][j] = Math.min(
                steg[i - 1][j] + 1,
                steg[i][j - 1] + 1,
                steg[i - 1][j - 1] + (lika ? 0 : 1)
            )

            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                steg[i][j] = Math.min(steg[i][j], steg[i - 2][j - 2] + 1)
            }
        }
    }

    return steg[a.length][b.length]
}

// "  Österrike " och "osterrike" ska räknas som samma svar
function stada(text) {
    return text
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z]/g, "")
}
