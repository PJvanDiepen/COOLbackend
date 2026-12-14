"use strict";

/*
zwitsers.js was kopie indelen.js van 0-0-0.nl versie 0.8.49

In de huidige versie van indelen.js is alles wat met zwitsers indelen heeft te maken verwijderd.
In de huidige versie van zwitsers.js is alles wat op indelen.js lijkt verwijderd.
 */

import { ranglijst } from "./reglement.js";

async function ranglijstOpPuntenRating(rondeNummer, deelnemers) {
    const lijst = await ranglijst(rondeNummer, deelnemers);
    lijst.sort(function (een, ander) {
        return ander.totaal() - een.totaal(); // van hoog naar laag
    });
    return lijst;
}

async function ranglijstOpPuntenWeerstandenRating(rondeNummer, deelnemers) {
    const lijst = await ranglijst(rondeNummer, deelnemers);
    for (const speler of lijst) {
        let i = 20;
        let wp = speler.oneven() * 5; // bijtelling oneven
        let sb = speler.oneven() * 50;
        while (speler.totalen[i]) { // indien rondeNummer
            const knsbNummer = speler.totalen[i + 2];
            if (knsbNummer) {
                let tegenstander = 0;
                while (lijst[tegenstander].knsbNummer !== knsbNummer) {
                    tegenstander++;
                }
                wp += lijst[tegenstander].totaal() - lijst[tegenstander].oneven() * 5;  // aftrek oneven
                if (speler.totalen[i + 3] === 2) { // wint van tegenstander
                    sb += lijst[tegenstander].totaal() * 10 - lijst[tegenstander].oneven() * 50;
                } else if (speler.totalen[i + 3] === 1) { // remise met tegenstander
                    sb += lijst[tegenstander].totaal() * 5 - lijst[tegenstander].oneven() * 25;
                }
            } else {
                if (speler.totalen[i] === rondeNummer - 1) {
                    wp -= 5; // in ranglijst na vorige ronde geen aftrek of bijtelling oneven
                    sb -= 50;
                }
            }
            i = i + 4; // rondeNummer, laatstKleur, knsbNummer en score
        }
        speler.weerstandsPuntenInvullen(wp);
        speler.sonnebornBergerInvullen(sb);
    }
    lijst.sort(function (een, ander) {
        return ander.totaal() - een.totaal() || ander.sonnebornBerger() - een.sonnebornBerger() || ander.weerstandsPunten() - een.weerstandsPunten();
    });
    return lijst;
}


/**
 * zwitsersIndelen deelt in volgens de reglementen van het FIDE Dutch system
 *
 * https://spp.fide.com/c-04-3-fide-dutch-system/
 *
 * ?param r ranglijst (= A.1 initial ranking list)
 * ?returns ingedeelde partijen of false
 */
function zwitsersIndelen(r, pogingen, eerst) {
    console.log(`=== zwitsersIndelen === poging #${pogingen.length}`);
    let partijen = [];
    let oneven = r.length % 2 === 0 ? 0 : r.length - 1;
    if (oneven) {
        while (r[oneven].oneven()) { // Absolute Criteria C.2
            console.log(`${r[oneven].naam} was al oneven`);
            oneven--;
        }
        console.log(`${r[oneven].naam} is oneven`);
        partijen.push([oneven, oneven]);
    }
    if (eerst) {
        console.log(`eerst indelen: ${r[eerst].naam}`);
        if (!zwitsersVooruit(r, eerst, eerst + 1, partijen)) {
            console.log(`eerst vooruit indelen: ${r[eerst].naam} is ook mislukt!`);
            if (!zwitsersAchteruit(r, eerst, eerst - 1, partijen)) {
                console.log(`eerst achteruit indelen: ${r[eerst].naam} is ook mislukt!`);
                return false;
            }
        }
    }
    const mislukt = [];
    let volgendeGroep = 0;
    while (volgendeGroep < r.length) {
        const van = volgendeGroep;
        const tot = puntenGroep(r, van);
        volgendeGroep = tot + 1;
        const helftGroep = van + Math.floor((volgendeGroep - van) / 2);
        let wisselKleur = 1; // indien geen kleurVoorkeur begin met 1 = zwart, 0 = wit
        for (let i = van; i <= tot; i++) {
            if (!reedsIngedeeld(r, i, partijen)) {
                console.log(`indelen: ${r[i].naam}`);
                if (!zwitsersVooruitIndelen(r, i, wisselKleur, helftGroep, partijen)) {
                    console.log(`vooruit indelen: ${r[i].naam} is mislukt!`);
                    mislukt.push(i);
                }
                wisselKleur = wisselKleur ? 0 : 1;
            }
        }
    }
    for (const speler of mislukt) {
        if (!pogingen.includes(speler)) {
            pogingen.push(speler);
            partijen = zwitsersIndelen(r, pogingen, speler);
            if (partijen) {
                break;
            }
        }
    }
    return partijen;
}

/**
 * maak puntenGroep (= A.3 Scoregroup) in ranglijst van tot
 *
 * @param r ranglijst
 * @param van in ranglijst
 * @returns {number} tot in ranglijst
 */
function puntenGroep(r, van) {
    const einde = r.length - 1;
    if (van >= einde) {
        console.log(`geen nieuwe puntenGroep tot: ${einde}`);
        return einde;
    }
    let tot = van;
    for (let i = 0; i < r.length; i++) {
        if (r[van].totaal() === r[i].totaal()) {
            tot = i;
        }
    }
    const helft = Math.floor((tot + 1 - van) / 2);
    console.log(`helft: ${helft} *****`);
    if (helft > 0) {
        return tot;
    }
    console.log(`puntenGroep verlengen`);
    return puntenGroep(r, tot + 1);
}

/**
 * indien speler in partijen staat is speler reedsIngedeeld
 *
 * @param r ranglijst TODO uitsluitend voor print
 * @param speler in ranglijst
 * @param partijen na indelen
 * @returns {boolean} indien reedsIngedeeld
 */
function reedsIngedeeld(r, speler, partijen) {
    for (const p of partijen) {
        if (p.includes(speler)) {
            console.log(`${r[speler].naam} reeds ingedeeld`);
            return true;
        }
    }
    return false;
}

/**
 * zwitsersVoooruitIndelen probeert speler in te delen met tegenstander lager op de ranglijst
 *
 * @param r ranglijst
 * @param speler in ranglijst
 * @param wisselKleur indien geen voorkeur 1 = zwart, 0 = wit
 * @param tegenstander in ranglijst
 * @param partijen na indelen
 * @returns {boolean} indien speler is ingedeeld
 */
function zwitsersVooruitIndelen(r, speler, wisselKleur, tegenstander, partijen) {
    for (let i = tegenstander; i < r.length; i++) {
        if (!reedsIngedeeld(r, i, partijen)) {
            console.log(`${r[speler].naam} tegen ${r[i].naam} ? ${r[speler].tegen(i)} en ${juisteKleurVoorkeur(r[speler], r[i])} kleur: ${metWit(r[speler], r[i], wisselKleur)}`);
        }
        if (!reedsIngedeeld(r, i, partijen) && r[speler].tegen(i) && juisteKleurVoorkeur(r[speler], r[i])) {
            if (metWit(r[speler], r[i], wisselKleur)) {
                partijen.push([i, speler]);
            } else {
                partijen.push([speler, i]);
            }
            return true;
        }
    }
    return false;
}

function zwitsersVooruit(r, speler, tegenstander, partijen) {
    for (let i = tegenstander; i < r.length; i++) {
        if (!i === speler && !reedsIngedeeld(r, i, partijen) && !r[speler].tegen(i)) {
            if (metWit(r[speler], r[i], metZwart(r[speler], r[i]))) {
                partijen.push([i, speler]);
            } else {
                partijen.push([speler, i]);
            }
            return true;
        }
    }
    return false;
}

function zwitsersAchteruit(r, speler, tegenstander, partijen) {
    for (let i = tegenstander; i >= 0; i--) {
        if (!i === speler && !reedsIngedeeld(r, i, partijen) && !r[speler].tegen(i)) {
            if (metWit(r[speler], r[i], metZwart(r[speler], r[i]))) {
                partijen.push([i, speler]);
            } else {
                partijen.push([speler, i]);
            }
            return true;
        }
    }
    return false;
}

/**
 * juistKleurVoorkeur zorgt voor Absolute Criteria C.3
 * speler en tegenstander mogen niet dezelfde voorkeur hebben voor een kleur
 *
 * @param speler
 * @param tegenstander
 * @returns {boolean} indien juisteKleurVoorkeur
 */
function juisteKleurVoorkeur(speler, tegenstander) {
    if (speler.saldoWitZwart() > 0) { // speler heeft voorkeur voor wit
        return tegenstander.saldoWitZwart() <= 0;
    } else if (speler.saldoWitZwart() < 0) { // speler heeft voorkeur voor zwart
        return tegenstander.saldoWitZwart() >= 0;
    } else {
        return true // speler heeft geen voorkeur
    }
}