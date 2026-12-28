// Dörren in till servern. Den skickar varje spelare till rätt rum.

export { Rum } from "./rum.js"

export default {
    async fetch(request, env) {
        const adress = new URL(request.url)

        // Adressen ser ut så här: /rum/ABCD
        const traff = adress.pathname.match(/^\/rum\/([A-Z]{4})$/)

        if (!traff) {
            return new Response("Sidan finns inte", { status: 404 })
        }

        if (request.headers.get("Upgrade") !== "websocket") {
            return new Response("Hit kopplar bara spelet upp sig", { status: 426 })
        }

        // Samma rumskod ger alltid samma rum
        const rumskod = traff[1]
        return env.RUM.getByName(rumskod).fetch(request)
    }
}
