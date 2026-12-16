
"use strict";

import * as db from "./db.js";
import * as html from "./html.js";
import { o_o_o, init, vorigeRonde, volgendeRonde } from "./o_o_o.js";

import * as zyq from "./zyq.js";

/*
    verwerk vereniging=[vereniging]
    of
    verwerk team=<teamCode>&competitie=<teamCode>
 */

(async function() {
    await init();
    console.log("start.js");
    html.id("kop").textContent =
        `${o_o_o.vereniging}${html.SCHEIDING}${db.seizoenVoluit(o_o_o)}${html.SCHEIDING}${db.teamVoluit(o_o_o.competitie)}`;
    const plaatje = html.id("plaatje");
    if (true) { // TODO (o_o_o.vereniging === "Waagtoren")
        plaatje.append(html.plaatje("images/waagtoren.gif",60, 150, 123));
    }
    const menuKeuzes = [];
    if (o_o_o.competitie === db.RAPID_COMPETITIE && o_o_o.seizoen > "2324") {
        menuKeuzes.push(
            [db.IEDEREEN, "Ranglijst", `./Swiss/Rapid${o_o_o.seizoen}/`]);
    } else {
        const ronde = vorigeRonde();
        menuKeuzes.push(
            [db.IEDEREEN, `Ranglijst na ronde ${ronde}`,`ranglijst.html?ronde=${ronde}`], // menu0
            [db.IEDEREEN, `Uitslagen ronde ${ronde}`,`ronde.html?ronde=${ronde}`]); // menu1
    }
    if (volgendeRonde()) { // menu2 TODO Definitieve indeling
        menuKeuzes.push([db.GEREGISTREERD, `Voorlopige indeling ronde ${volgendeRonde()}`, "indelen.html"]); // menu2
    }
    if (false && zyq.gebruiker.mutatieRechten === db.IEDEREEN) { // indien niet geregistreerd
        menuKeuzes.push([db.IEDEREEN, "Aanmelden voor 0-0-0", "aanmelden.html"]);
    }
    menuKeuzes.push(
        [db.GEREGISTREERD, "Aanmelden / Afzeggen", "agenda.html"],
        [db.BESTUUR, "Overzicht voor bestuur", "bestuur.html?leden=int"],
        [db.GEREGISTREERD, "Overzicht voor teamleiders", "teamleider.html"]);
    for (let i = 0; i < menuKeuzes.length; i++) {
        const [minimumRechten, tekst, naarPagina] = menuKeuzes[i];
        if (minimumRechten <= zyq.gebruiker.mutatieRechten ) {
            html.id(`menu${i}`).append(html.naarPaginaEnTerug(naarPagina,tekst)); // menu0..6 op deze pagina
        }
    }
    menuKeuzes.push(
        [db.IEDEREEN, db.MENU], // hier worden de menuKeuzes van andere pagina's tussengevoegd
        [db.GEREGISTREERD, "systeembeheer", "beheer.html"]);
    sessionStorage.setItem(db.MENU, JSON.stringify(menuKeuzes)); // algemeen menu voor de volgende pagina's
    seizoenSelecteren(o_o_o.competitie);
    await competitieSelecteren();
})();

function seizoenSelecteren() {
    const seizoenenSelectie = [];
    for (const seizoen of db.tak(o_o_o.club).seizoen) {
        seizoenenSelectie.push([seizoen.seizoen, seizoen.seizoenTekst]);
    }
    html.selectie(html.id("seizoenSelecteren"), o_o_o.seizoen, seizoenenSelectie, function (seizoen) {
        html.zelfdePagina(`seizoen=${seizoen}&competitie=${db.INTERNE_COMPETITIE}&team=${db.INTERNE_COMPETITIE}`);
    });
}

// TODO zie o_o_o.js: teamSelecteren
async function competitieSelecteren() {
    const competities = (await zyq.localFetch(`/${o_o_o.club}/${o_o_o.seizoen}/teams`)).filter(function (team) {
        return db.isCompetitie(team);
    }).map(function (team) {
        return [team.teamCode, team.omschrijving];
    });
    html.selectie(html.id("competitieSelecteren"), o_o_o.competitie, competities, function (competitie) {
        html.zelfdePagina(`team=${competitie}&competitie=${competitie}`);
    });
}
