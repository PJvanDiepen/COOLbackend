"use strict";

import * as html from "./html.js";
import * as db from "./db.js";
import { o_o_o, init, competitieTitel, rondeGegevens } from "./o_o_o.js"

import * as zyq from "./zyq.js";
/*
    verwerk ronde=<rondeNummer>
           &resultaten=<resultaten>
           &wit=<knsbNummer>

    terug naar ronde.html
 */
const AANTAL_RESULTATEN = 2; // uitslag.resultaten varchar(9) TODO aantal resultaten volgens reglement
const rondeNummer = Number(html.params.get("ronde"));
const resultaten = html.params.get("resultaten").split("");
if (resultaten.length === 0) {
    resultaten[0] = " ";
}
const speler = Number(html.params.get("wit"));


(async function() {
    await init();
    competitieTitel();
    html.id("kop").textContent =
        `Ronde ${rondeNummer}${html.SCHEIDING}${zyq.datumLeesbaar(rondeGegevens(o_o_o.team, rondeNummer))}`;
    const lijst = html.id("uitslagen");
    const uitslagen = await zyq.serverFetch(
        `/${o_o_o.club}/${o_o_o.seizoen}/${o_o_o.competitie}/${rondeNummer}/ronde`); // actuele situatie
    const uitslag = eenUitslag(uitslagen, speler);
    if (uitslagen.length === 0) {
        lijst.append(html.rij("nog", "geen", "uitslagen", "")); // TODO kan toch niet?
    } else {
        for (let i = 0; i < resultaten.length; i++) {
            if (i % 2 === 0) { // speler met wit en tegenstander met zwart
                lijst.append(html.rij(
                    i === 0 ? uitslag.bordNummer : "",
                    zyq.naarSpeler({knsbNummer: speler, naam: uitslag.wit}),
                    zyq.naarSpeler({knsbNummer: uitslag.tegenstanderNummer, naam: uitslag.zwart}),
                    db.resultaatInvullen.get(resultaten[i])));
            } else { // speler met zwart en tegenstander met wit
                lijst.append(html.rij(
                    "",
                    zyq.naarSpeler({knsbNummer: uitslag.tegenstanderNummer, naam: uitslag.zwart}),
                    zyq.naarSpeler({knsbNummer: speler, naam: uitslag.wit}),
                    resultaatRevanche(resultaten[i])));
            }
        }
        /*
        Bij eerste resultaat heeft speler wit en bij laatste resultaat
        indien het aantal resultaten is oneven is.
        De gebruiker kan alleen het laatste resultaat wijzigen.
        Verder kan de gebruiker het laatste resultaat wissen of een revanche toevoegen,
        waarbij de speler afwisselend met wit en zwart speelt.
         */
        const metWit = resultaten.length % 2 === 1;
        html.id("wit").addEventListener("click", function () {
            wijzigResultaat(metWit ? db.WINST : db.VERLIES);
        });
        html.id("remise").addEventListener("click", function() {
            wijzigResultaat(db.REMISE);
        });
        html.id("zwart").addEventListener("click", function () {
            wijzigResultaat(metWit ? db.VERLIES : db.WINST);
        });
        if (resultaten[resultaten.length - 1] === " " || resultaten.length >= AANTAL_RESULTATEN) {
            html.id("revanche").disabled = true; // geen revanche
        } else {
            html.id("revanche").addEventListener("click", function () {
                resultaten.push(" "); // blanco revanche toevoegen
                wijzigResultaten();
            });
        }
        html.id("wissen").addEventListener("click", function () {
            if (resultaten.length === 1) {
                wijzigResultaat(" "); // resultaat wissen
            } else {
                resultaten.pop(); // revanche wissen
                wijzigResultaten();
            }
        });
    }
    html.id("opslaan").addEventListener("click", async function () {
        if (await zyq.serverFetch(`/${zyq.uuidToken}/${o_o_o.club}/${o_o_o.seizoen}/${o_o_o.competitie}` +
            `/${rondeNummer}/${speler}/uitslag/${resultaten.join("")}/${uitslag.tegenstanderNummer}`)) {
            html.anderePagina(
                `ronde.html?ronde=${rondeNummer}&wit=${speler}&zwart=${uitslag.tegenstanderNummer}`);
        }
    });
})();

function eenUitslag(uitslagen, knsbNummer) {
    for (const uitslag of uitslagen) {
        if (uitslag.knsbNummer === knsbNummer) {
            return uitslag;
        }
    }
    return uitslagen[0];
}


function resultaatRevanche(resultaat) {
    return db.resultaatInvullen.get(
        resultaat === db.WINST ? db.VERLIES : resultaat === db.VERLIES ? db.WINST : resultaat);
}

function wijzigResultaat(resultaat) {
    resultaten[resultaten.length - 1] = resultaat;
    wijzigResultaten();
}

function wijzigResultaten() {
    html.zelfdePagina(
        `ronde=${rondeNummer}&resultaten=${resultaten.join("")}&wit=${speler}`);
}