"use strict";

import * as html from "./html.js";
import * as db from "./db.js";
import { o_o_o, init } from "./o_o_o.js";

import * as zyq from "./zyq.js";

/*
    verwerk lid=<knsbNummer>
 */
const ratinglijstMaandJaarInvullen = new Map([]); // [naam CSV-bestand, [maand, jaar]]

(async function() {
    await init();
    const personen = await zyq.serverFetch(`/${o_o_o.club}/${o_o_o.seizoen}/personen`);
    console.log(personen);
    html.menu(zyq.gebruiker.mutatieRechten,
        [db.ONTWIKKELAAR, "speler conversie", async function() {
            let mutaties = 0;
            const jaar = 2000 + Number(o_o_o.seizoen.substring(0, 2));
            for (const speler of personen) {
                if (speler.knsbNummer > db.KNSB_NUMMER && speler.knsbRating && speler.interneRating) {
                    const rating = await zyq.serverFetch(`/rating/9/${speler.knsbNummer}`); // 1 september
                    if (rating) {
                        const uuid = zyq.uuidToken;
                        const seizoen = o_o_o.seizoen;
                        const knsbNummer = speler.knsbNummer;
                        const knsbRating = rating.knsbRating;
                        const interneRating = Math.max(speler.interneRating, knsbRating);
                        await zyq.serverFetch(
                            `/${uuid}/rating/wijzigen/${seizoen}/${knsbNummer}/${knsbRating}/${interneRating}/${jaar}-09-01`);
                        mutaties++;
                    }
                }
            }
            console.log({mutaties});
        }]);
    html.id("kop").textContent =
        `${db.seizoenVoluit(o_o_o)}${html.SCHEIDING}overzicht voor bestuur`;
    await ledenLijst(
        personen,
        Number(html.params.get("lid")),
        html.id("aantallen"),
        html.id("lijst"));
    await alleRatinglijsten(html.id("ratinglijsten"));
    await leesRatinglijst(html.id("csvFile"), html.id("informeer"));
})();

async function ledenLijst(personen, lidNummer, aantallen, lijst) {
    lijst.append(html.rij(
        html.naarPagina(`aanmelden.html`, "----- iemand toevoegen -----"),
        "", // knsbNummer
        "", // knsbRating
        "", // knsbTeam
        "", // nhsbTeam
        "", // rollen
        "")); // laatste
    let aantalGebruikers = 0;
    let aantalLeden = 0;
    let aantalNietKnsb = 0;
    for (const lid of personen) {
        const knsbNummer = Number(lid.knsbNummer);
        if (lid.mutatieRechten) {
            aantalGebruikers++;
        }
        if (knsbNummer > db.TIJDELIJK_LID_NUMMER && lid.datum) { // filter op vereniging TODO op seizoen
            aantalLeden++;
            if (knsbNummer < db.KNSB_NUMMER) {
                aantalNietKnsb++;
            }
            const naam = html.naarPagina(`lid.html?lid=${knsbNummer}`, lid.naam);
            html.verwerkt(naam,knsbNummer === lidNummer);
            lijst.append(html.rij(
                naam,
                knsbNummer > 1000000 ? knsbNummer : "",
                lid.knsbRating || "",
                lid.knsbTeam || "",
                lid.nhsbTeam || "",
                `${lid.interneRol || ""}, ${lid.knsbRol || ""}, ${lid.nhsbRol || ""}, ${lid.bestuurRol || ""}`
                + `, ${lid.mutatieRechten || ""}`, // TODO vervangen door "heeft uuid"
                lid.datum ? zyq.datumLeesbaar(lid) : ""));
        }
    }
    aantallen.append(html.rij(personen.length - 11, "personen in 0-0-0")); // aantal personen zonder onbekend en 10 x niemand
    aantallen.append(html.rij(aantalGebruikers, "gebruikers van 0-0-0"));
    aantallen.append(html.rij(aantalLeden, "leden"));
    aantallen.append(html.rij(aantalNietKnsb, "niet lid van KNSB"));
}

async function alleRatinglijsten(lijst) {
    const lijsten = await zyq.serverFetch(`/rating/lijsten`);
    const ratingJaar = [];
    for (const lijst of lijsten) {
        const {maand, jaar} = lijst;
        ratingJaar[Number(maand)] = Number(jaar);
    }
    const datum = new Date();
    const ditJaar = datum.getFullYear();
    const dezeMaand = datum.getMonth() + 1;
    for (let i = 12; i > 0; i--) {
        const maand = (i + dezeMaand) > 12 ? (i + dezeMaand) - 12: (i + dezeMaand);
        const jaar = (i + dezeMaand) > 12 ? ditJaar : ditJaar - 1;
        const juisteJaar = ratingJaar[maand] === jaar;
        const naam = `${jaar}-${zyq.voorloopNul(maand)}-KNSB`;
        lijst.append(html.rij(html.naarPaginaEnTerug(
            `https://schaakbond.nl/wp-content/uploads/${jaar}/${zyq.voorloopNul(maand)}/${naam}.zip`,
            `Ratinglijst 1 ${db.maandInvullen.get(maand)} ${jaar}`),
            juisteJaar ? "" : `${naam}.zip`,
            juisteJaar ? "" : `${naam}.csv`,
            juisteJaar ? html.VINKJE : html.KRUISJE));
        ratinglijstMaandJaarInvullen.set(`${naam}.csv`, [maand, jaar]);
    }
}

/*
Zie Matt Frisbie: Professional JavaScript for Web Developers blz. 760
 */
async function leesRatinglijst(filesList, output) {
    filesList.addEventListener("change", function (event) {
        const files = event.target.files;
        if (!ratinglijstMaandJaarInvullen.has(files[0].name)) {
            html.tekstToevoegen(output, `\n${files[0].name} is geen ratinglijst.`);
        } else {
            const [maand, jaar] = ratinglijstMaandJaarInvullen.get(files[0].name);
            html.tekstToevoegen(output, `\n${files[0].name} verwerken met maand = ${maand} en jaar = ${jaar}.`);
            const reader = new FileReader();
            reader.readAsText(files[0]);
            reader.onerror = function() {
                html.tekstToevoegen(output, `\n${files[0].name} lezen gaat fout met code: ${reader.error.code}.`);
            };
            reader.onload = async function() {
                const regels = reader.result.split('\r\n');
                if (regels.shift() === "Relatienummer;Naam;Titel;FED;Rating;Nv;Geboren;S" && regels.pop() === "") { // zonder eerste en laatste regel
                    const verwijderd = await zyq.serverFetch(`/${zyq.uuidToken}/rating/verwijderen/${maand}`);
                    const toevoegen = regels.length;
                    html.tekstToevoegen(output, `\nDe ratinglijst van ${db.maandInvullen.get(maand)} had ${verwijderd} en krijgt ${toevoegen} KNSB leden.`);
                    for (const regel of regels) {
                        await zyq.serverFetch(`/${zyq.uuidToken}/rating/toevoegen/${maand}/${jaar}/${regel}`);
                    }
                    html.zelfdePagina();
                } else {
                    html.tekstToevoegen(output, `\n${files[0].name} heeft niet de juiste naam of bevat geen ratinglijst.`);
                }
            };
        }
    });
}