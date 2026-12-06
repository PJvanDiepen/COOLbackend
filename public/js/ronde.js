"use strict";

import * as html from "./html.js";
import * as db from "./db.js";
import { o_o_o, init, competitieTitel, rondeGegevens, rondeSelecteren } from "./o_o_o.js"

import * as zyq from "./zyq.js";

/*
    verwerk ronde=<rondeNummer>
           &wit=<knsbNummer>
           &zwart=<knsbNummer>
 */
(async function() {
    await init();
    competitieTitel();
    o_o_o.team = o_o_o.competitie;
    const rondeNummer = Number(html.params.get("ronde"));
    const wit = Number(html.params.get("wit"));
    const zwart = Number(html.params.get("zwart"));

    html.menu(zyq.gebruiker.mutatieRechten,
        [db.ONTWIKKElAAR, `backup uitslagen ronde ${rondeNummer}` , async function () {
            zyq.backupSQL("uitslag", await zyq.serverFetch(
                `/${o_o_o.club}/${o_o_o.seizoen}/${o_o_o.team}/${rondeNummer}/backup/uitslagen/${rondeNummer}`));
        }],
        [db.WEDSTRIJDLEIDER, `verwijder indeling ronde ${rondeNummer}`, async function () {
            const mutaties = await zyq.serverFetch(
                `/${zyq.uuidToken}/${o_o_o.club}/${o_o_o.seizoen}/${o_o_o.team}/${rondeNummer}/verwijder/indeling`);
            if (mutaties) {
                html.anderePagina(`indelen.html?ronde=${rondeNummer}`)
            } else {
                console.log(`Verwijder indeling ronde ${rondeNummer} is mislukt.`);
            }
        }],
        [db.BEHEERDER, `verwijder ronde ${rondeNummer} (pas op!)`, async function () {
            const mutaties = await zyq.serverFetch(
                `/${zyq.uuidToken}/${o_o_o.club}/${o_o_o.seizoen}/${o_o_o.team}/${rondeNummer}/verwijder/ronde`);
            if (!mutaties) {
                console.log(`Verwijder ronde ${rondeNummer} is mislukt.`);
            }
        }]);
    await rondeSelecteren(o_o_o.competitie, rondeNummer);
    await uitslagenRonde(rondeNummer, wit, zwart, html.id("uitslagen"));
    html.id("kop").textContent =
        `Ronde ${rondeNummer}${html.SCHEIDING}${zyq.datumLeesbaar(rondeGegevens(o_o_o.team, rondeNummer))}`;
})();

async function uitslagenRonde(rondeNummer, wit, zwart, lijst) {
    const uitslagen = await zyq.serverFetch(
        `/${o_o_o.club}/${o_o_o.seizoen}/${o_o_o.competitie}/${rondeNummer}/ronde`); // actuele situatie
    if (uitslagen.length === 0) {
        lijst.append(html.rij("nog", "geen", "uitslagen", ""));
    } else {
        for (const uitslag of uitslagen) {
            if (uitslag.resultaten.length < 1) {
                lijst.append(html.rij(
                    uitslag.bordNummer,
                    zyq.naarSpeler({knsbNummer: uitslag.knsbNummer, naam: uitslag.wit}),
                    zyq.naarSpeler({knsbNummer: uitslag.tegenstanderNummer, naam: uitslag.zwart}),
                    uitslagWijzigen(rondeNummer, uitslag, "..-..")));
            } else {
                const eersteResultaat =
                    uitslagWijzigen(rondeNummer, uitslag, db.resultaatInvullen.get(uitslag.resultaten[0]));
                html.verwerkt(eersteResultaat, uitslag.knsbNummer === wit || uitslag.tegenstanderNummer === zwart);
                lijst.append(html.rij(
                    uitslag.bordNummer,
                    zyq.naarSpeler({knsbNummer: uitslag.knsbNummer, naam: uitslag.wit}),
                    zyq.naarSpeler({knsbNummer: uitslag.tegenstanderNummer, naam: uitslag.zwart}),
                    eersteResultaat));
                if (uitslag.resultaten.length > 1) {
                    const tweedeResultaat =
                        uitslagWijzigen(rondeNummer, uitslag, resultaatRevanche(uitslag.resultaten[1]));
                    lijst.append(html.rij(
                        "",
                        zyq.naarSpeler({knsbNummer: uitslag.tegenstanderNummer, naam: uitslag.zwart}),
                        zyq.naarSpeler({knsbNummer: uitslag.knsbNummer, naam: uitslag.wit}),
                        tweedeResultaat));
                }
            }
        }
    }
}

function uitslagWijzigen(rondeNummer, uitslag, resultaat) {
    return resultatenInvullen(uitslag)
        ? html.naarPaginaEnTerug(
            `uitslag.html?ronde=${rondeNummer}&resultaten=${uitslag.resultaten}&wit=${uitslag.knsbNummer}`,
            resultaat)
        : resultaat;
}

// TODO zie api.js function gebruikerRechten(uuid)
function resultatenInvullen(uitslag)  {
    if (zyq.gebruiker.mutatieRechten >= db.WEDSTRIJDLEIDER) {
        return true;
    } else if (zyq.gebruiker.mutatieRechten >= db.GEREGISTREERD && uitslag.resultaat === "") { // indien nog geen resultaat
        return uitslag.knsbNummer === zyq.gebruiker.knsbNummer || uitslag.tegenstanderNummer === zyq.gebruiker.knsbNummer;
    } else {
        return false;
    }
}

function resultaatRevanche(resultaat) {
    return db.resultaatInvullen.get(
        resultaat === db.WINST ? db.VERLIES : resultaat === db.VERLIES ? db.WINST : resultaat);
}
