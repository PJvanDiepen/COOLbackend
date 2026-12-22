"use strict"

const Gebruiker = require("./models/gebruiker");
const Mutatie = require("./models/mutatie");
const Persoon = require("./models/persoon");
const Rating = require("./models/rating");
const Ronde = require("./models/ronde");
const Speler = require("./models/speler");
const Team = require("./models/team");
const Uitslag = require("./models/uitslag");

const { fn, ref } = require("objection");

const package_json = require("./package.json");

const synchroon = {
    versie: package_json.version,
    serverStart: new Date(),
    compleet: 1,
    revisie: []
}

const os = require("os");

console.log({
    node: process.versions.node,
    platform: os.platform(),
        type: os.type(),
        versie: os.version(),
        release: os.release(),
        arch: os.arch()
});

const db = require("./modules/db.cjs");

/*
data met db.cjs voor de server en met met db.js voor de browser.

Op de server is data zo veel mogelijk compleet uit de MySQL database,
zodat het niet nodig is om steeds opnieuw te lezen.
De browser synchroniseert data met de server aan de hand van het volgnummer in compleet van synchroon.
De data op de server krijgt een nieuw volgnummer na het muteren van de MySQL database
en opnieuw lezen uit de MySQL database.
 */
db.clubToevoegen(synchroon.compleet,
    { clubCode: db.WAAGTOREN, vereniging: "Waagtoren", teamNaam: "Waagtoren" });
for (const seizoen of ["1819", "1920", "2021", "2122", "2223", "2324", "2425", "2526", "2627"]) {
    db.seizoenToevoegen(synchroon.compleet, {clubCode: db.WAAGTOREN, seizoen: seizoen});
}

db.clubToevoegen(synchroon.compleet,
    { clubCode: db.WAAGTOREN_JEUGD, vereniging: "Waagtoren", teamNaam: "Waagtoren jeugd" });
for (const seizoen of ["2309", "2401"]) {
    db.seizoenToevoegen(synchroon.compleet, {clubCode: db.WAAGTOREN_JEUGD, seizoen: seizoen});
}

async function databaseLezen(clubCode, seizoen, teamCode, rondeNummer) {
    const eenSeizoen = db.tak(clubCode, seizoen);
    if (eenSeizoen.team.length === 0) {
        const teams = await Team.query()
            .where("team.clubCode", clubCode)
            .where("team.seizoen", seizoen);
        for (const team of teams) {
            db.teamToevoegen(synchroon.compleet, team);
        }
    }
    if (teamCode === undefined) {
        return eenSeizoen.team; // alle teams
    }
    const eenTeam = db.tak(clubCode, seizoen, teamCode);
    if (eenTeam.ronde.length === 0) {
        const ronden = await Ronde.query()
            .where("ronde.clubCode", clubCode)
            .where("ronde.seizoen", seizoen)
            .where("ronde.teamCode", teamCode);
        for (const ronde of ronden) {
            db.rondeToevoegen(synchroon.compleet, ronde);
        }
    }
    // if (rondeNummer === undefined) {
    return eenTeam.ronde; // alle ronden
    // } TODO const eenRonde, eventueel uitslagen inlezen en toevoegen en return alle uitslagen
}

/**
 * De url van een api-endpoint bestaat uit een of meer commando's en parameters
 * de vaste parameters van een endpoint staan in een vaste volgorde.
 *
 *  :uuid
 *      uuidToken van een gebruiker
 *      deze ontbreekt indien de informatie openbaar is en de gebruiker niets muteert
 *  :club
 *      clubCode van de vereniging
 *  :seizoen
 *      van de interne competities en (externe) teams per vereniging
 *  :team of :competitie
 *      teamCode van competitie of (extern) team
 *  :ronde
 *      rondeNummer van ronde van competitie of (extern) team
 *  :speler
 *      knsbNummer van deelnemer
 *
 *  Na de vaste parameters volgt het commando van het endpoint
 *  en daarna eventueel andere parameters
 *      /:uuid/:club/:seizoen/:competitie/:ronde/:speler:/uitslag/:tegenstander/:resultaten
 *      enz.
 *
 *  Indien vaste parameters ontbreken staat het commando op die plek,
 *  maar niet waar :uuid ontbreekt
 *      /:club/club
 *      enz.
 *
 *  Een api-endpoint geeft een antwoord (object) met compleet en andere properties.
 */
module.exports = function (url) {

    /*
    Frontend: o_o_o.js
     */
    url.get("/synchroon", async function (ctx) {
        ctx.body = JSON.stringify(synchroon);
    });

    /*
    Frontend: o_o_o.js
     */
    url.get("/vragen", async function (ctx) {
        ctx.body = JSON.stringify({compleet: 1, data: db.vragen});
    });

    /*
    Frontend: o_o_o.js
     */
    url.get("/:club/club", async function (ctx) {
        ctx.body = db.tak(ctx.params.club).zonderSeizoen();
    });

    /*
    Frontend: o_o_o.js
     */
    url.get("/:club/seizoenen", function (ctx) {
        ctx.body = db.tak(ctx.params.club).seizoen.map(function (seizoen) {
            return seizoen.zonderTeam();
        });
    });

    /*
    Frontend: o_o_o.js
     */
    url.get("/:club/:seizoen/teams", async function (ctx) {
        const teams = await databaseLezen(ctx.params.club, ctx.params.seizoen);
        ctx.body = teams.map(function (team) {
            return team.zonderRonde();
        });
    });

    /*
Frontend: o_o_o.js
 */
    url.get("/:club/:seizoen/:team/ronden", async function (ctx) {
        const ronden = await databaseLezen(ctx.params.club, ctx.params.seizoen, ctx.params.team);
        ctx.body = ronden.map(function (ronde) {
            return ronde.zonderUitslag();
        });
    });

    // geef values zonder keys van 1 kolom -----------------------------------------------------------------------------

    /*
    Frontend: zyq.js
     */
    url.get("/api", async function (ctx) {
        ctx.body = JSON.stringify(db.vragen); // zie app.js
    });

    /*
    Frontend: beheer.js
     */
    url.get("/versie", async function (ctx) {
        ctx.body = JSON.stringify(
            {versie: package_json.version, tijdstip: synchroon.serverStart});
    });

    /*
    Frontend: beheer.js
     */
    url.get("/geheugen", async function (ctx) {
        ctx.body = JSON.stringify([os.freemem(), os.totalmem()]);
    });

    /*
    Frontend: zyq.js
     */
    url.get("/gewijzigd", async function (ctx) {
        ctx.body = laatsteMutaties;
    });

    /*
    Frontend: indelen.js
     */
    url.get("/:uuid/:club/:seizoen/:competitie/:ronde/deelnemers", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let deelnemers = {};
        if (gebruiker.juisteRechten(db.GEREGISTREERD)) { // voorlopige indeling uitsluitend voor geregistreerde gebruikers
            deelnemers = await Uitslag.query()
                .select("uitslag.knsbNummer")
                .where("uitslag.clubCode", ctx.params.club)
                .where("uitslag.seizoen", ctx.params.seizoen)
                .where("uitslag.teamCode", ctx.params.competitie)
                .where("uitslag.rondeNummer", ctx.params.ronde)
                .where("uitslag.partij", db.MEEDOEN);
        }
        if (deelnemers.length === 0) { // voor opnieuw indelen reeds gespeelde ronde
            deelnemers = await Uitslag.query()
                .select("uitslag.knsbNummer")
                .whereIn("uitslag.partij", [db.INTERNE_PARTIJ, db.ONEVEN, db.REGLEMENTAIRE_WINST])
                .where("uitslag.clubCode", ctx.params.club)
                .where("uitslag.seizoen", ctx.params.seizoen)
                .where("uitslag.teamCode", ctx.params.competitie)
                .where("uitslag.rondeNummer", ctx.params.ronde);
        }
        ctx.body = deelnemers.map(function(uitslag) {return uitslag.knsbNummer});
    });

    // geef key - value paren per kolom ----------------------------------------------------------------------

    /*
    spelers die externe competitie spelen tijdens interne competitie

    Frontend: indelen.js
     */
    url.get("/:uuid/:club/:seizoen/uithuis/:datum", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let uithuis = {};
        if (gebruiker.juisteRechten(db.GEREGISTREERD)) {
            uithuis = await Uitslag.query()
                .select("naam", "uitslag.knsbNummer", "uitslag.partij")
                .join("persoon", "persoon.knsbNummer", "uitslag.knsbNummer")
                .whereIn("uitslag.partij", [db.EXTERN_THUIS, db.EXTERN_UIT])
                .where("uitslag.clubCode", ctx.params.club)
                .where("uitslag.seizoen", ctx.params.seizoen)
                .whereNot("uitslag.teamCode", ref("uitslag.competitie"))
                .where("uitslag.datum",ctx.params.datum)
                .orderBy(["uitslag.partij", "naam"]);
        }
        ctx.body = uithuis;
    });

    /*
    Alle personen met spelers per seizoen

    Frontend: bestuur.js
   */
    url.get("/:club/:seizoen/personenX", async function (ctx) {
        ctx.body = await Persoon.query()
            .with("interne", function (qb) {
                qb.from("speler")
                    .select("knsbNummer", "knsbRating as rating", "rol as interneRol")
                    .where("clubCode", ctx.params.club)
                    .where("seizoen", ctx.params.seizoen)
                    .where("teamCode", db.INTERNE_COMPETITIE);
            })
            .with("knsb", function (qb) {
                qb.from("speler")
                    .select("knsbNummer", "teamCode as KNSB", "rol as knsbRol")
                    .where("clubCode", ctx.params.club)
                    .where("seizoen", ctx.params.seizoen)
                    .whereRaw('?? REGEXP ?', ['teamCode', '^[0-9]+$']);
            })
            .with("nhsb", function (qb) {
                qb.from("speler")
                    .select("knsbNummer", "teamCode as NHSB", "rol as nhsbRol")
                    .where("clubCode", ctx.params.club)
                    .where("seizoen", ctx.params.seizoen)
                    .where(fn("substring", ref("teamCode"), 1, 1),"n");
            })
            .with("rol", function (qb) {
                qb.from("speler")
                    .select("knsbNummer", "rol as bestuur")
                    .where("clubCode", ctx.params.club)
                    .where("seizoen", ctx.params.seizoen)
                    .where("teamCode", "rol");
            })
            .with("laatste", function (qb) {
                qb.from("uitslag")
                    .select("knsbNummer")
                    .max("datum as uitslagDatum") // max(datum) heeft een naam nodig!
                    .where("clubCode", ctx.params.club)
                    .whereNotIn("resultaten", ["", "a", "o"])
                    .groupBy("knsbNummer")
            })
            .select(
                "persoon.*",
                "interne.rating", "interne.interneRol",
                "knsb.KNSB", "knsb.knsbRol",
                "nhsb.NHSB", "nhsb.nhsbRol",
                "rol.bestuur",
                "gebruiker.mutatieRechten",
                "laatste.uitslagDatum"
            )
            .from("persoon")
            .leftJoin("interne", "interne.knsbNummer", "persoon.knsbNummer")
            .leftJoin("knsb", "knsb.knsbNummer", "persoon.knsbNummer")
            .leftJoin("nhsb", "nhsb.knsbNummer", "persoon.knsbNummer")
            .leftJoin("rol", "rol.knsbNummer", "persoon.knsbNummer")
            .leftJoin("laatste", "laatste.knsbNummer", "persoon.knsbNummer")
            .leftJoin("gebruiker", "gebruiker.knsbNummer", "persoon.knsbNummer")
            .orderBy("persoon.naam");
    });

    url.get("/:club/:seizoen/personen", async function (ctx) {
        ctx.body = await Persoon.query()
            .with("s", function (qb) {
                qb.from("speler")
                    .where("speler.clubCode", ctx.params.club)
                    .where("speler.seizoen", ctx.params.seizoen)
            })
            .select("persoon.naam",
                "persoon.knsbNummer",
                "s.nhsbTeam",
                "s.knsbTeam",
                "s.knsbRating",
                "s.datum",
                "s.interneRating",
                "s.intern1",
                "s.intern2",
                "s.intern3",
                "s.intern4",
                "s.intern5",
                "gebruiker.mutatieRechten",
                "gebruiker.datumEmail")
            .leftJoin("s", "persoon.knsbNummer", "s.knsbNummer")
            .leftJoin("gebruiker", "persoon.knsbNummer", "gebruiker.knsbNummer")
            .orderBy("naam");
    });

    /*
    with s as
    (select * from speler clubCode = @club and seizoen = @seizoen and knsbNummer = @knsbNummer)
    select p.*, s.*, g.mutatieRechten, g.datumEmail
    from persoon p
    left join s on s.knsbNummer = p.knsbNummer
    left join gebruiker g on g.knsbNummer = p.knsbNummer
    where p.knsbNummer = @knsbNummer;

    Frontend: lid.js en agenda.js
     */
    url.get("/:club/:seizoen/persoon/:knsbNummer", async function (ctx) {
        const persoon = await Persoon.query()
            .with("s", function (qb) {
                qb.from("speler")
                    .where("speler.clubCode", ctx.params.club)
                    .where("speler.seizoen", ctx.params.seizoen)
                    .where("speler.knsbNummer", ctx.params.knsbNummer)
            })
            .select("persoon.naam",
                "persoon.knsbNummer",
                "s.nhsbTeam",
                "s.knsbTeam",
                "s.knsbRating",
                "s.datum",
                "s.interneRating",
                "s.intern1",
                "s.intern2",
                "s.intern3",
                "s.intern4",
                "s.intern5",
                "gebruiker.mutatieRechten",
                "gebruiker.datumEmail")
            .leftJoin("s", "persoon.knsbNummer", "s.knsbNummer")
            .leftJoin("gebruiker", "persoon.knsbNummer", "gebruiker.knsbNummer")
            .where("persoon.knsbNummer", ctx.params.knsbNummer);
        ctx.body = persoon.length > 0 ? persoon[0] : {naam: "onbekend", knsbNummer: 0};
    });

    /*
    -- ronden per seizoen en competitie met aantal uitslagen TODO wordt aantalResultaten ergens gebruikt?
    with u as
      (select seizoen, teamCode, rondeNummer, count(resultaten) aantalResultaten
      from uitslag where clubCode = @club and seizoen = @seizoen and teamCode = @team and resultaten in ("1", "0", "½") group by rondeNummer)
    select r.*, ifnull(aantalResultaten, 0) resultaten from ronde r
    left join u on r.clubCode = u.clubCode and r.seizoen = u.seizoen and r.teamCode = u.teamCode and r.rondeNummer = u.rondeNummer
    where r.seizoen = @seizoen and r.teamCode = @team
    order by r.rondeNummer;

    Frontend: o_o_o.js
     */
    url.get("/:club/:seizoen/:competitie/ronde/selecteren", async function (ctx) {
        ctx.body = await Ronde.query()
            .with("u",function (qb) {
                qb.from("uitslag")
                    .select("uitslag.clubCode",
                        "uitslag.seizoen",
                        "uitslag.teamCode",
                        "uitslag.rondeNummer",
                        {aantalResultaten: fn("count", "uitslag.resultaten")})
                    .whereIn(fn("substring", ref("uitslag.resultaten"), 1, 1),
                        [db.WINST, db.VERLIES, db.REMISE])
                    .where("uitslag.clubCode", ctx.params.club)
                    .where("uitslag.seizoen", ctx.params.seizoen)
                    .where("uitslag.teamCode", ctx.params.competitie)
                    .groupBy("uitslag.rondeNummer")
            })
            .select("ronde.*",
                {resultaten: fn("ifnull", ref("aantalResultaten"), -1)}) // TODO zie /indeling
            .leftJoin("u", function(join) {
                join.on("u.clubCode", "ronde.clubCode")
                    .on("u.seizoen", "ronde.seizoen")
                    .on("u.teamCode", "ronde.teamCode")
                    .on("u.rondeNummer", "ronde.rondeNummer")})
            .where("ronde.seizoen", ctx.params.seizoen)
            .where("ronde.teamCode", ctx.params.competitie)
            .orderBy("ronde.rondeNummer");
    });

    /*
    -- ranglijst
    select
      s.knsbNummer,
      naam,
      subgroep(@seizoen, @versie, s.knsbNummer) as subgroep,
      totalen(@seizoen, @versie, s.knsbNummer, @datum) as totalen
    from speler s
    join persoon p on s.knsbNummer = p.knsbNummer
    where clubCode = @club and seizoen = @seizoen
    order by totalen desc;

    Frontend: reglement.js
     */
    url.get("/:club/:seizoen/:competitie/:ronde/ranglijst/:datum/:versie", async function (ctx) {
        ctx.body = await Speler.query()
            .select("speler.knsbNummer",
                "persoon.naam",
                {subgroep: fn("subgroep",
                        ctx.params.club,
                        ctx.params.seizoen,
                        ctx.params.versie,
                        ref("speler.knsbNummer"))},
                {totalen: fn("totalen",
                        ctx.params.club,
                        ctx.params.seizoen,
                        ctx.params.competitie,
                        ctx.params.ronde,
                        ctx.params.datum,
                        ctx.params.versie,
                        ref("speler.knsbNummer"))})
            .join("persoon", "persoon.knsbNummer", "speler.knsbNummer")
            .where("clubCode",ctx.params.club)
            .where("seizoen", ctx.params.seizoen)
            .where("teamCode", ctx.params.competitie)
            .orderBy("totalen", "desc");
    });

    /*
    -- punten van alle uitslagen per speler
    select u.datum,
        u.rondeNummer,
        u.bordNummer,
        u.witZwart,
        u.tegenstanderNummer,
        p.naam,
        u.resultaten,
        u.teamCode,
        u.partij,
        r.uithuis,
        r.tegenstander,
        punten(
          @seizoen,
          @versie,
          waardeCijfer(@versie, rating(@seizoen, @knsbNummer)),
          u.teamCode,
          u.partij,
          u.tegenstanderNummer,
          u.resultaten) as punten
    from uitslag u
    join persoon p on u.tegenstanderNummer = p.knsbNummer
    join ronde r on u.clubCode = r.clubCode and u.seizoen = r.seizoen and u.teamCode = r.teamCode and u.rondeNummer = r.rondeNummer
    where u.seizoen = @seizoen
        and u.knsbNummer = @knsbNummer
        and u.competitie = @competitie
    order by u.datum, u.bordNummer;

    Frontend: speler.js
     */
    url.get("/:club/:seizoen/:competitie/uitslagen/:knsbNummer/:versie", async function (ctx) {
        ctx.body = await Uitslag.query()
            .select("uitslag.datum",
                "uitslag.rondeNummer",
                "uitslag.bordNummer",
                "uitslag.witZwart",
                "uitslag.tegenstanderNummer",
                "persoon.naam",
                "uitslag.resultaten",
                "uitslag.teamCode",
                "uitslag.partij",
                "ronde.uithuis",
                "ronde.tegenstander",
                {punten: fn("punten",
                        ctx.params.club,
                        ctx.params.seizoen,
                        ref("uitslag.teamCode"),
                        ctx.params.versie,
                        fn("waardeCijfer",
                            ctx.params.versie,
                            fn("rating", ctx.params.club, ctx.params.seizoen, ctx.params.knsbNummer)),
                        ref("uitslag.partij"),
                        ref("uitslag.tegenstanderNummer"),
                        ref("uitslag.resultaten"))})
            .join("persoon", "persoon.knsbNummer", "uitslag.tegenstanderNummer")
            .join("ronde", function(join) {
                join.on("uitslag.clubCode", "ronde.clubCode")
                    .on("uitslag.seizoen", "ronde.seizoen")
                    .on("uitslag.teamCode", "ronde.teamCode")
                    .on("uitslag.rondeNummer","ronde.rondeNummer")})
            .where("uitslag.clubCode", ctx.params.club)
            .where("uitslag.seizoen", ctx.params.seizoen)
            .where("uitslag.knsbNummer", ctx.params.knsbNummer)
            .where("uitslag.competitie", ctx.params.competitie)
            .orderBy(["uitslag.datum","uitslag.rondeNummer"]);
    });

    /*
    -- kalender voor alle interne en externe ronden per speler
    with
      s as (select * from speler where clubCode = @club and seizoen = @seizoen and knsbNummer = @knsbNummer),
      u as (select * from uitslag where clubCode = @club and seizoen = @seizoen and knsbNummer = @knsbNummer)
    select r.*, u.partij, u.competitie
      from ronde r
      join s on r.clubCode = s.clubCode and r.seizoen = s.seizoen
    left join u on u.clubCode = r.clubCode and r.seizoen = u.seizoen and r.teamCode = u.teamCode and r.rondeNummer = u.rondeNummer
    where r.clubCode = @club and r.seizoen = @seizoen and r.teamCode in (s.knsbTeam, s.nhsbTeam, s.intern1, s.intern2, s.intern3, s.intern4, s.intern5, u.teamCode))
    order by r.datum, r.teamCode, r.rondeNummer;

    Frontend: agenda.js
     */
    url.get("/:uuid/:club/:seizoen/kalender/:knsbNummer", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        if (gebruiker.juisteRechten(db.WEDSTRIJDLEIDER) || // kalender van andere gebruiker
            gebruiker.eigenData(db.GEREGISTREERD, ctx.params.knsbNummer)) { // alleen eigen kalender
         ctx.body = await Ronde.query()
             .with("s", function (qb) {
                 qb.from("speler")
                     .where("speler.clubCode", ctx.params.club)
                     .where("speler.seizoen", ctx.params.seizoen)
                     .where("speler.knsbNummer", ctx.params.knsbNummer)
             })
             .with("u",function (qb) {
                 qb.from("uitslag")
                     .where("uitslag.clubCode", ctx.params.club)
                     .where("uitslag.seizoen", ctx.params.seizoen)
                     .where("uitslag.knsbNummer", ctx.params.knsbNummer)
             })
             .select("ronde.*", "u.partij", "u.competitie")
             .join("s", function(join) {
                 join.on("s.clubCode", "ronde.clubCode")
                     .on("s.seizoen", "ronde.seizoen")
             })
             .leftJoin("u", function(join) {
                 join.on("u.clubCode", "ronde.clubCode")
                     .on("u.seizoen", "ronde.seizoen")
                     .on("u.teamCode", "ronde.teamCode")
                     .on("u.rondeNummer", "ronde.rondeNummer")
             })
             .where("ronde.clubCode", ctx.params.club)
             .where("ronde.seizoen", ctx.params.seizoen)
             .whereIn("ronde.teamCode", [ // indien speler
                 ref("s.teamCode"), // indien vaste speler in team of deelnemer in competitie
                 ref("u.teamCode")]) // indien speler invaller in team
             .orderBy(["ronde.datum", "ronde.teamCode", "ronde.rondeNummer"]);
        } else {
            ctx.body = [];
        }
    });

    /*
    Frontend: teamleider.js
     */
    url.get("/:club/:seizoen/teamleden", async function (ctx) {
        ctx.body = await Speler.query()
            .select("speler.*", "persoon.naam")
            .join("persoon", "speler.knsbNummer", "persoon.knsbNummer")
            .where("speler.clubCode", ctx.params.club)
            .where("speler.seizoen", ctx.params.seizoen)
            .orderBy("speler.knsbRating", "desc");
    });

    /*
    -- uitslagen interne competitie per ronde
    select
        uitslag.bordNummer,
        uitslag.knsbNummer,
        wit.naam,
        uitslag.tegenstanderNummer,
        zwart.naam,
        uitslag.resultaten
    from uitslag
    join persoon as wit on uitslag.knsbNummer = wit.knsbNummer
    join persoon as zwart on uitslag.tegenstanderNummer = zwart.knsbNummer
    where clubCode = @club and seizoen = @seizoen and teamCode = @teamCode and rondeNummer = @ronde and witZwart = "w"
    order by uitslag.seizoen, bordNummer;

    Frontend: ronde.js
     */
    url.get("/:club/:seizoen/:team/:ronde/ronde", async function (ctx) {
        ctx.body = await Uitslag.query()
            .select("uitslag.bordNummer",
                "uitslag.knsbNummer",
                {wit: ref("wit.naam")},
                "uitslag.tegenstanderNummer",
                {zwart: ref("zwart.naam")},
                "resultaten")
            .join("persoon as wit", "uitslag.knsbNummer", "wit.knsbNummer")
            .join("persoon as zwart", "uitslag.tegenstanderNummer", "zwart.knsbNummer")
            .where("uitslag.clubCode", ctx.params.club)
            .where("uitslag.seizoen", ctx.params.seizoen)
            .where("uitslag.teamCode", ctx.params.team)
            .where("uitslag.rondeNummer", ctx.params.ronde)
            .where("uitslag.witZwart", db.WIT)
            .orderBy("uitslag.bordNummer");
    });

    /*
    -- uitslagen en planning externe competitie per team
    select uitslag.rondeNummer,
        uitslag.bordNummer,
        uitslag.witZwart,
        uitslag.resultaten,
        uitslag.partij,
        uitslag.knsbNummer,
        persoon.naam,
    from uitslag
    join persoon on uitslag.knsbNummer = persoon.knsbNummer
    where uitslag.clubCode = @club and uitslag.seizoen = @seizoen and uitslag.teamCode = @team
    order by uitslag.seizoen, uitslag.rondeNummer, uitslag.bordNummer;

    Frontend: 0-0-0.js
     */
    url.get("/:club/:seizoen/:team/team", async function (ctx) {
        ctx.body = await Uitslag.query()
            .select("uitslag.rondeNummer",
                "uitslag.bordNummer",
                "uitslag.witZwart",
                "uitslag.resultaten",
                "uitslag.partij",
                "uitslag.knsbNummer",
                "persoon.naam")
            .join("persoon", "uitslag.knsbNummer", "persoon.knsbNummer")
            .where("uitslag.clubCode", ctx.params.club)
            .where("uitslag.seizoen", ctx.params.seizoen)
            .where("uitslag.teamCode", ctx.params.team)
            .orderBy(["uitslag.seizoen","uitslag.rondeNummer","uitslag.bordNummer"]);
    });

    /*
    -- alle externe wedstrijden van het seizoen
    select r.*, bond, poule, omschrijving, borden, naam from ronde r
    join team t on r.seizoen = t.seizoen and r.teamCode = t.team
    join persoon on teamleider = knsbNummer
    where r.seizoen = @seizoen and r.teamCode not in ("int", "ipv")
    order by r.datum, r.teamCode;

    Frontend: ronde.js
     */
    url.get("/:club/:seizoen/wedstrijden", async function (ctx) {
        ctx.body = await Ronde.query()
            .select("ronde.*",
                "team.bond",
                "team.poule",
                "team.omschrijving",
                "team.borden",
                "persoon.naam")
            .join("team", function(join) {
                join.on("team.clubCode", "ronde.clubCode")
                    .on("team.seizoen", "ronde.seizoen")
                    .on("team.teamCode", "ronde.teamCode")})
            .join("persoon", "team.teamleider", "persoon.knsbNummer")
            .where("ronde.clubCode", ctx.params.club)
            .where("ronde.seizoen", ctx.params.seizoen)
            .whereNotIn("ronde.teamCode",[db.INTERNE_COMPETITIE, db.RAPID_COMPETITIE, db.JEUGD_COMPETITIE])
            .orderBy(["ronde.datum", "ronde.teamCode"]);
    });

    /*
    Frontend: bestuur.js
     */
    url.get("/rating/lijsten", async function (ctx) {
        const lijsten = [];
        for (let i = 0; i < 12; i++) {
            const lijst = await Rating.query()
                .select("rating.maand", "rating.jaar")
                .where("rating.maand", i)
                .limit(1);
            if (lijst.length) {
                lijsten.push(lijst[0]);
            }
        }
        ctx.body = lijsten;
    });

    /*
    Frontend: lid.js
     */
    url.get("/rating/:maand/:knsbNummer", async function (ctx) {
        const rating = await Rating.query()
            .select("knsbNummer", "knsbNaam", "knsbRating", "maand", "jaar")
            .where("maand", ctx.params.maand)
            .where("knsbNummer", ctx.params.knsbNummer);
        ctx.body = rating.length > 0
            ? rating[0]
            : {knsbNummer: ctx.params.knsbNummer, knsbNaam: "onbekend", maand: 0, jaar: 0};
    });

    /*
    Frontend: speler.js
     */
    url.get("/rating/:knsbNummer", async function (ctx) {
        ctx.body = await Rating.query()
            .select("knsbNummer", "knsbNaam", "knsbRating", "maand", "jaar")
            .where("knsbNummer", ctx.params.knsbNummer)
            .orderBy([{column: "jaar", order: "desc"}, {column: "maand", order: "desc"}]);
    });

    /*
    Frontend: aanmelden.js
     */
    url.get("/naam/:maand/:zoek/:aantal", async function (ctx) {
        ctx.body = await Rating.query()
            .select("knsbNummer", "knsbNaam", "knsbRating", "geboorteJaar", "sekse", "maand", "jaar")
            .where("maand", ctx.params.maand)
            .where("knsbNaam", "regexp", ctx.params.zoek)
            .limit(Number(ctx.params.aantal));
    });

    /*
    -- zoek in naam
    select p.*, g.*
    from persoon p left join gebruiker g on g.knsbNummer = p.knsbNUmmer
    where p.naam regexp "jan";

    Frontend: aanmelden.js
     */
    url.get("/naam/gebruiker/:zoek", async function (ctx) {
        ctx.body = await Persoon.query()
            .select("persoon.knsbNummer", "naam", "gebruiker.mutatieRechten")
            .leftJoin("gebruiker", function(join) {
                join.on("gebruiker.knsbNummer", "persoon.knsbNummer")})
            .where("naam", "regexp", ctx.params.zoek);
    });

    /*
    Frontend: beheer.js
     */
    url.get("/backup/personen", async function (ctx) {
        ctx.body = await Persoon.query()
            .orderBy(["naam", "knsbNummer"]);
    });

    /*
    Frontend: beheer.js
     */
    url.get("/:club/:seizoen/backup/teams", async function (ctx) {
        ctx.body = await Team.query()
            .where("team.clubCode", ctx.params.club)
            .where("team.seizoen", ctx.params.seizoen)
            .orderBy("teamCode");
    });

    /*
    Frontend: beheer.js
     */
    url.get("/:club/:seizoen/backup/ronde", async function (ctx) { // TODO /ronden werkt niet!
        ctx.body = await Ronde.query()
            .where("clubCode", ctx.params.club)
            .where("seizoen", ctx.params.seizoen)
            .orderBy(["teamCode", "rondeNummer"]);
    });

    /*
    Frontend: beheer.js
     */
    url.get("/:club/:seizoen/:team/spelers", async function (ctx) {
        ctx.body = await Speler.query()
            .where("clubCode", ctx.params.club)
            .where("seizoen", ctx.params.seizoen)
            .where("teamCode", ctx.params.team)
            .orderBy("knsbNummer");
    });

    /*
    Frontend: ronde.js
     */
    url.get("/:club/:seizoen/:team/:ronde/backup/uitslagen/:tot", async function (ctx) {
        ctx.body = await Uitslag.query()
            .where("clubCode", ctx.params.club)
            .where("seizoen", ctx.params.seizoen)
            .where("teamCode", ctx.params.team)
            .whereBetween("rondeNummer", [ctx.params.ronde, ctx.params.tot])
            .orderBy(["rondeNummer", "bordNummer", "partij", "witZwart", "knsbNummer"]);
    });

    /*
    Frontend: speler.js
     */
    url.get("/:club/:seizoen/backup/speler/:knsbNummer", async function (ctx) {
        ctx.body = await Uitslag.query()
            .where("clubCode", ctx.params.club)
            .where("uitslag.seizoen", ctx.params.seizoen)
            .where("uitslag.knsbNummer", ctx.params.knsbNummer)
            .orderBy(["datum","rondeNummer"]);
    });

    /*
    Frontend: beheer.js
     */
    url.get("/:uuid/backup/gebruikers", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        if (gebruiker.juisteRechten(db.BEHEERDER)) {
            ctx.body = await Gebruiker.query().orderBy("knsbNummer");
        } else {
            ctx.body = {};
        }
    });

    /*
    Frontend: beheer.js
     */
    url.get("/:uuid/gebruikers", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        if (gebruiker.juisteRechten(db.BEHEERDER)) {
            ctx.body = await Gebruiker.query()
                .select("gebruiker.knsbNummer", "naam", "email", "mutatieRechten", "datumEmail")
                .join("persoon", "gebruiker.knsbNummer", "persoon.knsbNummer")
                .orderBy("naam");
        } else {
            ctx.body = await Gebruiker.query()
                .select("gebruiker.knsbNummer", "naam", "email", "mutatieRechten", "datumEmail")
                .join("persoon", "gebruiker.knsbNummer", "persoon.knsbNummer")
                .where("mutatieRechten", ">=", db.BEHEERDER);
        }
    });

    /*
    Frontend: beheer.js
     */
    url.get("/:uuid/mutaties/:van/:tot/:aantal", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        if (gebruiker.juisteRechten(db.BEHEERDER)) {
            ctx.body = await Mutatie.query()
                .select("naam", "mutatie.*")
                .join("persoon", "mutatie.knsbNummer", "persoon.knsbNummer")
                .whereBetween("invloed", [ctx.params.van, ctx.params.tot])
                .orderBy("tijdstip", "desc")
                .limit(ctx.params.aantal);
        } else {
            ctx.body = await Mutatie.query()
                .select("naam", "mutatie.*")
                .join("persoon", "mutatie.knsbNummer", "persoon.knsbNummer")
                .whereBetween("invloed", [ctx.params.van, ctx.params.tot])
                .where("mutatie.knsbNummer", gebruiker.dader.knsbNummer)
                .orderBy("tijdstip", "desc")
                .limit(ctx.params.aantal);
        }
    });

    /*
    email aan gebruiker om registratie te activeren

    Frontend: email.js
     */
    url.get("/:uuid/email/:knsbNummer", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        if (gebruiker.juisteRechten(db.BEHEERDER)) {
            ctx.body = await Gebruiker.query()
                .select("naam", "email", "uuidToken")
                .join("persoon", "gebruiker.knsbNummer", "persoon.knsbNummer")
                .where("gebruiker.knsbNummer", ctx.params.knsbNummer);
        } else {
            ctx.body = {};
        }
    });

    /*
    knsbNummer, naam en mutatieRechten van gebruiker opzoeken

    Frontend: zyq.js
     */
    url.get("/:uuid/gebruiker", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        ctx.body = gebruiker.dader;
    });

    // geef aantal mutaties --------------------------------------------------------------------------------------------

    /*
    registratie voor gebruiker activeren

    Database: gebruiker update

    Frontend: zyq.js
     */
    url.get("/:uuid/activeer", async function (ctx) {
        ctx.body = await Gebruiker.query().findById(ctx.params.uuid)
            .patch({datumEmail: fn("curdate")}); // TODO naar log
    });

    /*
    Database: gebruiker insert
              mutatie insert

    Frontend: lid.js
     */
    url.get("/:uuid/gebruiker/toevoegen/:knsbNummer/:email", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.BESTUUR)) {
            if (await Gebruiker.query().insert( {
                knsbNummer: ctx.params.knsbNummer,
                mutatieRechten: db.GEREGISTREERD,
                uuidToken: fn("uuid"),
                email: ctx.params.email} )) {
                aantal = 1;
                await mutatie(gebruiker, ctx, aantal, db.GEEN_INVLOED);
            }
        }
        ctx.body = aantal;
    });

    /*
    Database: gebruiker update
              mutatie insert

    Frontend: lid.js
     */
    url.get("/:uuid/gebruiker/email/:knsbNummer/:email", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.BEHEERDER) || gebruiker.eigenData(db.GEREGISTREERD, ctx.params.knsbNummer)) {
            if (await Gebruiker.query().findById(ctx.params.uuid).patch(
                {email: ctx.params.email})) {
                aantal = 1;
            }
            await mutatie(gebruiker, ctx, aantal, db.GEEN_INVLOED);
        }
        ctx.body = aantal;
    });

    /*
    Database: persoon insert
              mutatie insert

    Frontend: aanmelden.js
              bestuur.js
     */
    url.get("/:uuid/persoon/toevoegen/:knsbNummer/:naam", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let knsbNummer = Number(ctx.params.knsbNummer);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.BESTUUR)) {
            if (!knsbNummer) {
                const nummers = await Persoon.query()
                    .select("knsbNummer")
                    .where("knsbNummer", "<", db.KNSB_NUMMER) // hoogste tijdelijke knsbNummer
                    .orderBy("knsbNummer", "desc")
                    .limit(1);
                knsbNummer = nummers[0] ? Number(nummers[0].knsbNummer + 1) : 0;
            }
            if (knsbNummer && await Persoon.query().insert({knsbNummer: knsbNummer, naam: ctx.params.naam})) {
                aantal = 1;
                await mutatie(gebruiker, ctx, aantal, db.GEEN_INVLOED);
            }
        }
        ctx.body = knsbNummer;
    });

    /*
    Database: persoon update
              mutatie insert

    Frontend: lid.js
     */
    url.get("/:uuid/persoon/wijzigen/:lidNummer/:knsbNummer/:naam", async function (ctx) {
        ctx.body = await Persoon.query()
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.BEHEERDER)) {
            if (await Persoon.query().findById(ctx.params.lidNummer).patch(
                {knsbNummer: ctx.params.knsbNummer, naam: ctx.params.naam})) {
                aantal = 1;
                await mutatie(gebruiker, ctx, aantal, db.GEEN_INVLOED);
            }
        }
        ctx.body = aantal;
    });

    /*
    Database: rating delete

    Frontend: bestuur.js
     */
    url.get("/:uuid/rating/verwijderen/:maand", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.BESTUUR)) {
            aantal = await Rating.query().delete().where("rating.maand", ctx.params.maand);
            await mutatie(gebruiker, ctx, aantal, db.GEEN_INVLOED);
        }
        ctx.body = aantal;
    });

    /*
    KNSB ratinglijst is CSV bestand met 8 velden

    0 Relatienummer > knsbNummer
    1 Naam achternaam, voornaam > knsbNaam
    2 Titel IM, GM of ... > titel
    3 FED NED of ... > federatie
    4 Rating > knsbRating
    5 Nv > partijen
    6 Geboren > geboorteJaar
    7 S F of . > sekse

    Database: rating insert

    Frontend: bestuur.js
     */
    url.get("/:uuid/rating/toevoegen/:maand/:jaar/:csv", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.BESTUUR)) {
            const csv = ctx.params.csv.split(";");
            if (await Rating.query().insert({
                knsbNummer: Number(csv[0]),
                knsbNaam: csv[1],
                titel: csv[2],
                federatie: csv[3],
                knsbRating: Number(csv[4]),
                partijen: Number(csv[5]),
                geboorteJaar: Number(csv[6]),
                sekse: csv[7],
                maand: ctx.params.maand,
                jaar: ctx.params.jaar} )) {
                aantal = 1;
                // await mutatie(gebruiker, ctx, aantal, db.GEEN_INVLOED);
            }
        }
        ctx.body = aantal;
    });

    /*
    Database: speler insert
              mutatie insert

    Frontend: lid.js
     */
    url.get("/:uuid/:club/:seizoen/:competitie/speler/toevoegen/:knsbNummer/:knsbRating/:interneRating/:nhsb/:knsb/:competities/:datum", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.BESTUUR)) {
            const intern = teamCodes(ctx.params.competities);
            if (await Speler.query().insert({
                clubCode: ctx.params.club,
                seizoen: ctx.params.seizoen,
                teamCode: ctx.params.competitie,
                knsbNummer: ctx.params.knsbNummer,
                knsbRating: ctx.params.knsbRating,
                datum: ctx.params.datum,
                interneRating: ctx.params.interneRating,
                nhsbTeam: ctx.params.nhsb,
                knsbTeam: ctx.params.knsb,
                intern1: intern[0],
                intern2: intern[1],
                intern3: intern[2],
                intern4: intern[3],
                intern5: intern[4],
                rol: 0,
                emailZien: 0,
                telefoonZien: 0} )) {
                aantal = 1;
                await mutatie(gebruiker, ctx, aantal, db.GEEN_INVLOED);
            }
        }
        ctx.body = aantal;
    });

    /*
    Database: speler update
              mutatie insert

    Frontend: lid.js
     */
    url.get("/:uuid/:club/:seizoen/:competitie/speler/wijzigen/:knsbNummer/:knsbRating/:interneRating/:nhsb/:knsb/:competities/:datum", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.BESTUUR)) {
            const intern = teamCodes(ctx.params.competities);
            if (await Speler.query().findById([Number(ctx.params.club), ctx.params.seizoen, ctx.params.competitie, ctx.params.knsbNummer])
                .patch({knsbRating: ctx.params.knsbRating,
                    datum: ctx.params.datum,
                    interneRating: ctx.params.interneRating,
                    nhsbTeam: ctx.params.nhsb,
                    knsbTeam: ctx.params.knsb,
                    intern1: intern[0],
                    intern2: intern[1],
                    intern3: intern[2],
                    intern4: intern[3],
                    intern5: intern[4]})) {
                aantal = 1;
                await mutatie(gebruiker, ctx, aantal, db.GEEN_INVLOED);
            }
        }
        ctx.body = aantal;
    });

    /*
    Database: speler update

    Frontend: bestuur.js
     */
    url.get("/:uuid/:club/:seizoen/:competitie/speler/rating/:knsbNummer/:knsbRating/:interneRating/:datum", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.BESTUUR)) {
            if (await Speler.query().findById([ctx.params.club, ctx.params.seizoen, ctx.params.competitie, ctx.params.knsbNummer])
                .patch({knsbRating: ctx.params.knsbRating,
                    interneRating: ctx.params.interneRating,
                    datum: ctx.params.datum})) {
                aantal = 1;
            }
        }
        ctx.body = aantal;
    });

    /*
    wedstrijd in agenda toevoegen

    Database: uitslag insert
              mutatie insert

    Frontend: teamleider.js
     */
    url.get("/:uuid/:club/:seizoen/:team/:ronde/:speler/wedstrijd/toevoegen/:partij/:datum/:competitie", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.BESTUUR) || gebruiker.eigenTeam(db.TEAMLEIDER, ctx.params.team)) {
            if (ctx.params.partij === db.EXTERN_THUIS || ctx.params.partij === db.EXTERN_UIT) {
                const meedoen = magInvallen(ctx.params.speler, ctx.params.team, ctx.params.datum,
                    await Uitslag.query()
                    .select("teamCode", "partij", "datum")
                    .where("clubCode", ctx.params.club)
                    .where("seizoen", ctx.params.seizoen)
                    .where("knsbNummer", ctx.params.speler)
                    .where("datum", "<=", ctx.params.datum)
                    .orderBy("datum", "desc")); // vanaf laatste datum
                if (await Uitslag.query().insert({
                    clubCode: ctx.params.club,
                    seizoen: ctx.params.seizoen,
                    teamCode: ctx.params.team,
                    rondeNummer: ctx.params.ronde,
                    bordNummer: 0,
                    knsbNummer: ctx.params.speler,
                    partij: meedoen ? ctx.params.partij : db.NIET_MEEDOEN,
                    witZwart: "",
                    tegenstanderNummer: 0,
                    resultaten: "",
                    datum: ctx.params.datum,
                    competitie: ctx.params.competitie
                })) {
                    aantal = 1;
                    await mutatie(gebruiker, ctx, aantal, db.OPNIEUW_INDELEN);
                }
            }
        }
        ctx.body = aantal;
    });

    /*
    wedstrijd in agenda toevoegen

    Database: uitslag insert
              mutatie insert

    Frontend: agenda.js
    */
    url.get("/:uuid/:club/:seizoen/:team/:ronde/:speler/uitslag/toevoegen/:partij/:datum/:competitie", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0; // TODO ONTWIKKELAAR in db.cjs
        if (gebruiker.juisteRechten(db.ONTWIKKELAAR) || gebruiker.eigenData(db.GEREGISTREERD, ctx.params.speler)) {
            if (await Uitslag.query().insert({
                clubCode: ctx.params.club,
                seizoen: ctx.params.seizoen,
                teamCode: ctx.params.team,
                rondeNummer: ctx.params.ronde,
                bordNummer: 0,
                knsbNummer: ctx.params.speler,
                partij: ctx.params.partij,
                witZwart: "",
                tegenstanderNummer: 0,
                resultaten: "",
                datum: ctx.params.datum,
                competitie: ctx.params.competitie
            } )) {
                aantal = 1;
                await mutatie(gebruiker, ctx, aantal, db.OPNIEUW_INDELEN);
            }
        }
        ctx.body = aantal;
    });

    /*
    wedstrijd in agenda wijzigen

    -- uitslagen / ronden op dezelfde datum
    select u.*, r.uithuis
      from uitslag u
      join ronde r on r.clubCode = u.clubCode and r.seizoen = u.seizoen and r.teamCode = u.teamCode and r.rondeNummer = u.rondeNummer
    where u.clubCode = @club and u.seizoen = @seizoen and u.knsbNummer = @knsbNummer and u.datum = @datum
    order by u.teamCode, u.rondeNummer;

    Database: uitslag update
              mutatie insert

    Frontend: agenda.js

     */
    url.get("/:uuid/:club/:seizoen/:team/:ronde/:speler/planning/:partij/:datum", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.WEDSTRIJDLEIDER) || gebruiker.eigenData(db.GEREGISTREERD, ctx.params.speler)) {
            const ronden = await Uitslag.query()
                .select("uitslag.*", "ronde.uithuis")
                .join("ronde", function (join) {
                    join.on("uitslag.clubCode", "ronde.clubCode")
                        .on("uitslag.seizoen", "ronde.seizoen")
                        .on("uitslag.teamCode", "ronde.teamCode")
                        .on("uitslag.rondeNummer", "ronde.rondeNummer")
                })
                .where("uitslag.clubCode", ctx.params.club)
                .where("uitslag.seizoen", ctx.params.seizoen)
                .where("uitslag.knsbNummer", ctx.params.speler)
                .where("uitslag.datum", ctx.params.datum)
                .orderBy(["uitslag.teamCode", "uitslag.rondeNummer"]);
            const rondeWijzigen = ronden.findIndex(function(ronde) {
                return ronde.teamCode === ctx.params.team && ronde.rondeNummer === Number(ctx.params.ronde);
            });
            if (rondeWijzigen >= 0 && ronden[rondeWijzigen].partij === ctx.params.partij) { // partij niet gewijzigd?
                if (db.isPaar(ronden[rondeWijzigen])) {
                    aantal += await paarMuteren(ronden[rondeWijzigen]); // speler en tegenstander
                } else if (db.isMeedoen(ronden[rondeWijzigen])) {
                    aantal += await planningMuteren(ronden[rondeWijzigen], db.NIET_MEEDOEN);
                } else {
                    for (let i = 0; i < ronden.length; i++) {
                        if (i < rondeWijzigen) {
                            aantal += await planningMuteren(ronden[i], db.NIET_MEEDOEN);
                        } else if (i >= rondeWijzigen && ronden[i].teamCode === ronden[i].competitie) { // indien meer interne ronden per datum
                            aantal += await planningMuteren(ronden[i], db.MEEDOEN);
                        } else if (i === rondeWijzigen) {
                            aantal += await planningMuteren(ronden[i], ronden[rondeWijzigen].uithuis); // extern uit of thuis meedoen
                        } else {
                            aantal += await planningMuteren(ronden[i], db.NIET_MEEDOEN);
                        }
                    }
                }
                await mutatie(gebruiker, ctx, aantal, db.OPNIEUW_INDELEN);
            }
        }
        ctx.body = aantal;
    });

    /*
    Paren door handmatig indelen

    Frontend: paren.js en indelen.js
     */
    url.get("/:uuid/:club/:seizoen/:competitie/:ronde/paren", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let paren = {};
        if (gebruiker.juisteRechten(db.GEREGISTREERD)) {
            paren = await Uitslag.query()
                .select("uitslag.bordNummer",
                    "uitslag.knsbNummer",
                    {wit: ref("wit.naam")},
                    "uitslag.tegenstanderNummer",
                    {zwart: ref("zwart.naam")})
                .join("persoon as wit", "uitslag.knsbNummer", "wit.knsbNummer")
                .join("persoon as zwart", "uitslag.tegenstanderNummer", "zwart.knsbNummer")
                .where("uitslag.seizoen", ctx.params.seizoen)
                .where("uitslag.teamCode", ctx.params.competitie)
                .where("uitslag.rondeNummer", ctx.params.ronde)
                .where("uitslag.witZwart", db.WIT)
                .orderBy("uitslag.bordNummer");
        }
        ctx.body = paren;
    });

    /*
    Database: uitslag update
              mutatie insert

    Frontend: paren.js
     */
    url.get("/:uuid/:club/:seizoen/:competitie/:ronde/:speler/paar/:bord/:tegenstander", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.WEDSTRIJDLEIDER)) { // handmatig indelen
            const witSpeler = await Uitslag.query()
                .select("uitslag.partij")
                .findById([ctx.params.club, ctx.params.seizoen, ctx.params.competitie, ctx.params.ronde, ctx.params.speler]);
            const zwartSpeler = await Uitslag.query()
                .select("uitslag.partij")
                .findById([ctx.params.club, ctx.params.seizoen, ctx.params.competitie, ctx.params.ronde, ctx.params.tegenstander]);
            if (db.isGeenPaar(witSpeler) && db.isGeenPaar(zwartSpeler)
                && await Uitslag.query().findById(
                    [ctx.params.club, ctx.params.seizoen, ctx.params.competitie, ctx.params.ronde, ctx.params.speler])
                .patch({bordNummer: ctx.params.bord,
                    partij: witSpeler.partij === db.MEEDOEN ? db.INGEDEELD : db.TOCH_INGEDEELD, // indien NIET_MEEDOEN of PLANNING
                    witZwart: db.WIT,
                    tegenstanderNummer: ctx.params.tegenstander,
                    resultaten: ""})) {
                aantal++;
                if (await Uitslag.query().findById(
                    [ctx.params.club, ctx.params.seizoen, ctx.params.competitie, ctx.params.ronde, ctx.params.tegenstander])
                    .patch({bordNummer: ctx.params.bord,
                        partij: zwartSpeler.partij === db.MEEDOEN ? db.INGEDEELD : db.TOCH_INGEDEELD, // indien NIET_MEEDOEN of PLANNING
                        witZwart: db.ZWART,
                        tegenstanderNummer: ctx.params.speler,
                        resultaten: ""})) {
                    aantal++;
                }
            }
            await mutatie(gebruiker, ctx, aantal, db.OPNIEUW_INDELEN);
        }
        ctx.body = aantal;
    });

    /*
    Database: uitslag update
              mutatie insert

    Frontend: paren.js
     */
    url.get("/:uuid/:club/:seizoen/:competitie/:ronde/:speler/los/:bord/:tegenstander", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.WEDSTRIJDLEIDER)) { // handmatig indelen
            const witSpeler = await Uitslag.query()
                .select("uitslag.partij")
                .findById([ctx.params.club, ctx.params.seizoen, ctx.params.competitie, ctx.params.ronde, ctx.params.speler]);
            const zwartSpeler = await Uitslag.query()
                .select("uitslag.partij")
                .findById([ctx.params.club, ctx.params.seizoen, ctx.params.competitie, ctx.params.ronde, ctx.params.tegenstander]);
            if (db.isPaar(witSpeler) && db.isPaar(zwartSpeler)
                && await Uitslag.query().findById(
                    [ctx.params.club, ctx.params.seizoen, ctx.params.competitie, ctx.params.ronde, ctx.params.speler])
                .patch({bordNummer: 0,
                    partij: witSpeler.partij === db.INGEDEELD ? db.MEEDOEN : db.NIET_MEEDOEN, // indien TOCH_INGEDEELD
                    witZwart: "",
                    tegenstanderNummer: 0,
                    resultaten: ""})) {
                aantal++;
                if (await Uitslag.query().findById(
                    [ctx.params.club, ctx.params.seizoen, ctx.params.competitie, ctx.params.ronde, ctx.params.tegenstander])
                    .patch({bordNummer: 0,
                        partij: zwartSpeler.partij === db.INGEDEELD ? db.MEEDOEN : db.NIET_MEEDOEN, // indien TOCH_INGEDEELD
                        witZwart: "",
                        tegenstanderNummer: 0,
                        resultaten: ""})) {
                    aantal++;
                }
            }
            await mutatie(gebruiker, ctx, aantal, db.OPNIEUW_INDELEN);
        }
        ctx.body = aantal;
    });

    /*
    Database: uitslag update
              mutatie insert

    Frontend: indelen.js
     */
    url.get("/:uuid/:club/:seizoen/:competitie/:ronde/:speler/indelen/:bordNummer/:tegenstanderNummer", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.WEDSTRIJDLEIDER)) { // indeling definitief maken
            if (await Uitslag.query().findById(
                [ctx.params.club, ctx.params.seizoen, ctx.params.competitie, ctx.params.ronde, ctx.params.speler])
                .patch({bordNummer: ctx.params.bordNummer,
                    partij: db.INTERNE_PARTIJ,
                    witZwart: db.WIT,
                    tegenstanderNummer: ctx.params.tegenstanderNummer,
                    resultaten: ""})) {
                aantal++;
                if (await Uitslag.query().findById(
                    [ctx.params.club, ctx.params.seizoen, ctx.params.competitie, ctx.params.ronde, ctx.params.tegenstanderNummer])
                    .patch({bordNummer: ctx.params.bordNummer,
                        partij: db.INTERNE_PARTIJ,
                        witZwart: db.ZWART,
                        tegenstanderNummer: ctx.params.speler,
                        resultaten: ""})) {
                    aantal++;
                }
            }
            await mutatie(gebruiker, ctx, aantal, db.OPNIEUW_INDELEN);
        }
        ctx.body = aantal;
    });

    /*
    Database: uitslag update
              mutatie insert

    Frontend: indelen.js
     */
    url.get("/:uuid/:club/:seizoen/:competitie/:ronde/:speler/oneven", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.WEDSTRIJDLEIDER)) { // oneven definitief maken
            aantal = await Uitslag.query().findById(
                [ctx.params.club, ctx.params.seizoen, ctx.params.competitie, ctx.params.ronde, ctx.params.speler])
                .patch({partij: db.ONEVEN});
            await mutatie(gebruiker, ctx, aantal, db.OPNIEUW_INDELEN);
        }
        ctx.body = aantal;
    });

    /*
    Database: uitslag update
              mutatie insert

    Frontend: indelen.js
     */
    url.get("/:uuid/:club/:seizoen/:competitie/:ronde/afwezig", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.WEDSTRIJDLEIDER)) { // afwezig definitief maken
            aantal = await Uitslag.query()
                .whereIn("uitslag.partij", [db.NIET_MEEDOEN, db.PLANNING])
                .where("uitslag.clubCode", ctx.params.club)
                .where("uitslag.seizoen", ctx.params.seizoen)
                .where("uitslag.teamCode", ctx.params.competitie)
                .where("uitslag.rondeNummer", "<=", ctx.params.ronde) // ook voor eerdere ronden
                .patch({partij: db.AFWEZIG});
            await mutatie(gebruiker, ctx, aantal, db.NIEUWE_RANGLIJST);
        }
        ctx.body = aantal;
    });

    /*
    Database: uitslag update
              mutatie insert

    Frontend: indelen.js
     */
    url.get("/:uuid/:club/:seizoen/:competitie/:ronde/extern", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.WEDSTRIJDLEIDER)) { // extern uit en extern thuis definitief maken
            aantal = await Uitslag.query()
                .whereIn("uitslag.partij", [db.EXTERN_THUIS, db.EXTERN_UIT])
                .where("uitslag.clubCode", ctx.params.club)
                .where("uitslag.seizoen", ctx.params.seizoen)
                .where("uitslag.teamCode", ctx.params.competitie)
                .where("uitslag.rondeNummer", "<=", ctx.params.ronde) // ook voor eerdere ronden
                .patch({partij: db.EXTERNE_PARTIJ});
            await mutatie(gebruiker, ctx, aantal, db.NIEUWE_RANGLIJST);
        }
        ctx.body = aantal;
    });

    /*
    resultaten van indelen, oneven en afwezig terugdraaien
    resultaten van extern niet terugdraaien

    Database: uitslag update
              mutatie insert

    Frontend: indelen.js
     */
    url.get("/:uuid/:club/:seizoen/:competitie/:ronde/verwijder/indeling", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.WEDSTRIJDLEIDER)) { // definitief maken terugdraaien
            const aanmelden = await Uitslag.query()
                .whereIn("uitslag.partij", [db.INTERNE_PARTIJ, db.ONEVEN, db.REGLEMENTAIRE_WINST])
                .where("uitslag.clubCode", ctx.params.club)
                .where("uitslag.seizoen", ctx.params.seizoen)
                .where("uitslag.teamCode", ctx.params.competitie)
                .where("uitslag.rondeNummer", ctx.params.ronde)
                .patch({bordNummer: 0,
                    partij: db.MEEDOEN,
                    witZwart: "",
                    tegenstanderNummer: 0,
                    resultaten: ""});
            const afzeggen = await Uitslag.query()
                .where("uitslag.clubCode", ctx.params.club)
                .where("uitslag.seizoen", ctx.params.seizoen)
                .where("uitslag.teamCode", ctx.params.competitie)
                .where("uitslag.rondeNummer", ctx.params.ronde)
                .where("uitslag.partij", db.AFWEZIG)
                .patch({bordNummer: 0,
                    partij: db.NIET_MEEDOEN,
                    witZwart: "",
                    tegenstanderNummer: 0,
                    resultaten: ""});
            aantal = aanmelden + afzeggen;
            await mutatie(gebruiker, ctx, aantal, db.OPNIEUW_INDELEN);
        }
        ctx.body = aantal;
    });

    /*
    uitslag wijzigen

    Database: uitslag update
              mutatie insert

    Frontend: uitslag.js
     */
    url.get("/:uuid/:club/:seizoen/:competitie/:ronde/:speler/uitslag/:resultaten/:tegenstander", async function (ctx) {
        let aantal = 0;
        const resultatenTegenstander = resultatenZwart(ctx.params.resultaten);
        if (resultatenTegenstander.length === ctx.params.resultaten.length) { // correcte resultaten
            const gebruiker = await gebruikerRechten(ctx.params.uuid);
            if (gebruiker.juisteRechten(db.WEDSTRIJDLEIDER) || // uitslag van andere gebruiker wijzigen
                gebruiker.eigenData(db.GEREGISTREERD, ctx.params.speler) || // eigen uitslag wijzigen
                gebruiker.eigenData(db.GEREGISTREERD, ctx.params.tegenstander)) {
                const wit = await Uitslag.query()
                    .select("uitslag.knsbNummer", "uitslag.tegenstanderNummer")
                    .findById([ctx.params.club, ctx.params.seizoen, ctx.params.competitie, ctx.params.ronde, ctx.params.speler]);
                const zwart = await Uitslag.query()
                    .select("uitslag.knsbNummer", "uitslag.tegenstanderNummer")
                    .findById([ctx.params.club, ctx.params.seizoen, ctx.params.competitie, ctx.params.ronde, ctx.params.tegenstander]);
                if (wit.tegenstanderNummer === zwart.knsbNummer && zwart.tegenstanderNummer === wit.knsbNummer) {
                    if (await Uitslag.query().findById(
                        [ctx.params.club, ctx.params.seizoen, ctx.params.competitie, ctx.params.ronde, ctx.params.speler])
                        .patch({
                            witZwart: db.WIT,
                            resultaten: ctx.params.resultaten})) {
                        aantal++;
                    }
                    if (await Uitslag.query().findById(
                        [ctx.params.club, ctx.params.seizoen, ctx.params.competitie, ctx.params.ronde, ctx.params.tegenstander])
                        .patch({
                            witZwart: db.ZWART,
                            resultaten: resultatenTegenstander})) {
                        aantal++;
                    }
                    await mutatie(gebruiker, ctx, aantal, db.NIEUWE_RANGLIJST);
                }
            }
        }
        ctx.body = aantal;
    });

    /*
    Database: uitslag en ronde delete
              mutatie insert

    Frontend: ronde.js
     */
    url.get("/:uuid/:club/:seizoen/:competitie/:ronde/verwijder/ronde", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.BEHEERDER)) {
            const resultaten = await Uitslag.query()
                .whereIn(fn("substring", ref("uitslag.resultaten"), 1, 1),
                    [db.WINST, db.VERLIES, db.REMISE])
                .where("uitslag.clubCode", ctx.params.club)
                .where("uitslag.seizoen", ctx.params.seizoen)
                .where("uitslag.teamCode", ctx.params.competitie)
                .where("uitslag.rondeNummer", ctx.params.ronde)
                .limit(1);
            if (resultaten.length === 0) { // ronde en uitslagen verwijderen indien geen resultaten
                const uitslagen = await Uitslag.query().delete()
                    .where("uitslag.clubCode", ctx.params.club)
                    .where("uitslag.seizoen", ctx.params.seizoen)
                    .where("uitslag.teamCode", ctx.params.competitie)
                    .where("uitslag.rondeNummer", ctx.params.ronde);
                const ronden = await Ronde.query().delete()
                    .where("uitslag.clubCode", ctx.params.club)
                    .where("ronde.seizoen", ctx.params.seizoen)
                    .where("ronde.teamCode", ctx.params.competitie)
                    .where("ronde.rondeNummer", ctx.params.ronde);
                aantal = uitslagen + ronden;
                await mutatie(gebruiker, ctx, aantal, db.GEEN_INVLOED);
            }
        }
        ctx.body = aantal;
    });

    /*
    Database: persoon delete
              mutatie insert

    Frontend: lid.js
     */
    url.get("/:uuid/verwijder/persoon/:knsbNummer", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.BEHEERDER)) {
            const uitslagen = await Uitslag.query()
                .where("knsbNummer", ctx.params.knsbNummer)
                .limit(1);
            if (uitslagen.length === 0) { // speler, gebruiker en persoon verwijderen indien geen uitslagen
                const spelers = await Speler.query().delete()
                    .where("knsbNummer", ctx.params.knsbNummer);
                const gebruikers = await Gebruiker.query().delete()
                    .where("knsbNummer", ctx.params.knsbNummer);
                const personen = await Persoon.query().delete()
                    .where("knsbNummer", ctx.params.knsbNummer);
                aantal = spelers + gebruikers + personen;
                await mutatie(gebruiker, ctx, aantal, db.GEEN_INVLOED);
            }
        }
        ctx.body = aantal;
    });

    /*
    Database: mutatie delete
              mutatie insert

    Frontend: beheer.js
     */
    url.get("/:uuid/verwijder/mutaties", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.ONTWIKKELAAR)) {
            aantal = await Mutatie.query().delete()
                .where("knsbNummer", gebruiker.dader.knsbNummer);
            await mutatie(gebruiker, ctx, aantal, db.GEEN_INVLOED);
        }
        ctx.body = aantal;
    });

    /*
    conversie jeugd spelers 0-0-0.nl 0.8.61

    Database: speler insert

    Frontend: beheer.js
     */
    url.get("/:uuid/conversie", async function (ctx) {
        const gebruiker = await gebruikerRechten(ctx.params.uuid);
        let aantal = 0;
        if (gebruiker.juisteRechten(db.ONTWIKKELAAR)) {
            const spelers = await Speler.query()
                .where("clubCode", 0)
                .where("seizoen", "2324")
                .where("intern1", "ije");
            for (const speler of spelers) {
                if (await Speler.query().insert({
                    clubCode: 1,
                    seizoen: "2309",
                    teamCode: "ije",
                    knsbNummer: speler.knsbNummer,
                    knsbRating: speler.knsbRating,
                    datum: speler.datum,
                    interneRating: speler.interneRating,
                    nhsbTeam: "",
                    knsbTeam: "",
                    intern1: "",
                    intern2: "",
                    intern3: "",
                    intern4: "",
                    intern5: "",
                    rol: 0,
                    emailZien: 0,
                    telefoonZien: 0})) {
                    aantal++;
                }
            }
        }
        ctx.body = aantal;
    });
}

const laatsteMutaties = [];
let uniekeMutaties = 0;

async function mutatie(gebruiker, ctx, aantal, invloed) {
    if (aantal) {
        laatsteMutaties[invloed] = uniekeMutaties++;
        await Mutatie.query().insert({
            knsbNummer: gebruiker.dader.knsbNummer,
            volgNummer: uniekeMutaties,
            url: ctx.request.url.substring(38) // zonder uuid
                .replace("%C2%BD", db.REMISE)
                .replace("%20", " "),
            aantal: aantal,
            invloed: invloed});
    }
}

function teamCodes(competities) {
    const teamCode = [" ", " ", " ", " ", " "]; // voor intern1..5
    let i = 0;
    let j = 0;
    while (i < competities.length && j < teamCode.length) {
        teamCode[j] = competities.substring(i, i + 3);
        i += 3;
        j++;
    }
    return teamCode;
}

async function paarMuteren(uitslag) {
    const tegenstander = await Uitslag.query().findById(
        [uitslag.clubCode, uitslag.seizoen, uitslag.teamCode, uitslag.rondeNummer, uitslag.tegenstanderNummer]);
    if (!db.isPaar(tegenstander)) { // uitsluitend indien paar
        return 0;
    }
    let aantal = 0;
    if (await Uitslag.query().findById(
        [uitslag.clubCode, uitslag.seizoen, uitslag.teamCode, uitslag.rondeNummer, uitslag.knsbNummer])
        .patch({bordNummer: 0,
            partij: db.NIET_MEEDOEN, // speler heeft afgezegd
            witZwart: "",
            tegenstanderNummer: 0})) {
        aantal++;
    }
    if (await Uitslag.query().findById(
        [uitslag.seizoen, uitslag.teamCode, uitslag.rondeNummer, uitslag.tegenstanderNummer])
        .patch({bordNummer: 0,
            partij: uitslag.partij === db.INGEDEELD ? db.MEEDOEN : db.NIET_MEEDOEN, // indien TOCH_INGEDEELD
            witZwart: "",
            tegenstanderNummer: 0})) {
        aantal++;
    }
    return aantal;
}

async function planningMuteren(uitslag, partij) {
    if (!db.isPlanning(uitslag)) { // uitsluitend indien planning
        return 0;
    } else if (await Uitslag.query().findById(
        [uitslag.clubCode, uitslag.seizoen, uitslag.teamCode, uitslag.rondeNummer, uitslag.knsbNummer])
        .patch(
            {partij: partij})) {
        return 1;
    } else {
        return 0;
    }
}

const teamLeiders = new Map([ // TODO synchroniseren met browser
    ["1", 7970094], // Danny de Ruiter
    ["2", 7129991], // Gerard de Geus
    ["3", 6420557], // Jasper Seelemeijer
    ["4", 6212404], // Peter van Diepen
    ["5", 9077651], // Lennart van der Kraan
    ["n1", 7129991], // Gerard de Geus
    ["n2", 7758014], // Alex Albrecht
    ["n3", 6565801], // Ernst Hoogenes
    ["n4", 8485059], // Peter Duijs
    ["n5", 7321534], // Ronald Kamps
    ["v1", 8950876], // Jos Albers
    ["v2", 9176024]]); // Amit Roy

// TODO verplaatsen naar db.js en db.cjs
async function gebruikerRechten(uuid) {
    const dader = await Gebruiker.query()
        .findById(uuid)
        .select("persoon.knsbNummer", "mutatieRechten", "naam", "email")
        .join("persoon", "gebruiker.knsbNummer", "persoon.knsbNummer");

    function juisteRechten(minimum) {
        return Number(dader.mutatieRechten) >= minimum;
    }

    function eigenData(minimum, knsbNummer) {
        return juisteRechten(minimum) && dader.knsbNummer === Number(knsbNummer);
    }

    function eigenTeam(minimum, teamCode) {
        return juisteRechten(minimum) && dader.knsbNummer === teamLeiders.get(teamCode);
    }

    return Object.freeze({dader, juisteRechten, eigenData, eigenTeam});
}

/**
 * Controleer of de speler die is gevraagd magInvallen voor deze wedstrijd.
 *
 * @param speler die is gevraagd als invaller
 * @param team van het team waar de speler eventueel magInvallen
 * @param datum van de wedstrijd
 * @param uitslagen van wedstrijden van de speler vanaf datum
 * @returns {boolean} indien speler magInvallen
 */
function magInvallen(speler, team, datum, uitslagen) {
    if (uitslagen.length) {
        let i = 0; // andere wedstrijd op dezelfde datum?
        while (i < uitslagen.length && datumAmsterdam(uitslagen[i].datum) === datum) {
            if (uitslagen[i].partij !== db.NIET_MEEDOEN && uitslagen[i].teamCode !== team) {
                nietInvallen(speler, team, datum,
                    `want speelt al bij team ${uitslagen[i].teamCode}`);
                return false;
            }
            i++;
        }
        if (team.length > 1 && team.substring(1,2) === "b") { // bekerwedstrijd
            return true;
        }
        const knsbExtern = [];
        const nhsbExtern = [];
        while (i < uitslagen.length) {
            if (uitslagen[i].teamCode.substring(0,1) === "n") {
                nhsbExtern.push(uitslagen[i]);
            } else if (uitslagen[i].teamCode !== db.INTERNE_COMPETITIE) {
                knsbExtern.push(uitslagen[i]);
            }
            i++;
        }
        let invallenVoorHogerTeam = 0;
        // TODO volgorde teams uit database
        if (team.substring(0,1) !== "n") { // "9" invallen in KNSB-team
            for (const uitslag of knsbExtern) {
                if (uitslag.teamCode.length < 3 && uitslag.teamCode < team) {
                    invallenVoorHogerTeam++;
                }
            }
        } else if (team.length === 2) { // "n9" invallen in NHSB-team
            for (const uitslag of nhsbExtern) {
                if (uitslag.teamCode.length === 2 && uitslag.teamCode < team) {
                    invallenVoorHogerTeam++;
                }
            }
        } else { // "nv9" invallen in NHSB-viertal
            for (const uitslag of nhsbExtern) {
                if (uitslag.teamCode.length === 2) { // gewoon NHSB-team is hoger dan viertal
                    invallenVoorHogerTeam++;
                }
            }
        }
        /*
        Zie reglement KNSB artikel 12.4 en NHSB artikel 19.2
        (in poule met minder dan 7 teams niet meer dan 2 x invallen bij hoger team)
         */
        if (invallenVoorHogerTeam >= 3) {
            nietInvallen(speler, team, datum,
                `want was ${invallenVoorHogerTeam} keer invaller in hoger team`);
            return false;
        }
    }
    return true;
}

function datumAmsterdam(value) { // TODO zie issue #60 ISO datum in plaats van Date
    return new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Europe/Amsterdam",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).format(new Date(value));
}

function nietInvallen(speler, team, datum, reden) {
    console.log(`${speler} mag niet invallen bij team ${team} op ${datum}, ${reden}`);
}

/**
 * resultatenZwart maakt van de resultaten van het wit de resultaten van het zwart
 * Indien in resultatenWit niet correcte resultaten staan
 * zal resultatenZwart minder lang zijn dan resultatenWit.
 *
 * @param resultatenWit de resultaten van het wit
 * @returns {string} de resultaten van het zwart
 */
function resultatenZwart(resultatenWit) {
    if (resultatenWit === " ") {
        return " ";
    } else {
        const resultaatWit = resultatenWit.split("");
        const resultaatZwart = [];
        for (const resultaat of resultaatWit) {
            if (resultaat === db.WINST) {
                resultaatZwart.push(db.VERLIES);
            } else if (resultaat === db.REMISE) {
                resultaatZwart.push(db.REMISE);
            } else if (resultaat === db.VERLIES) {
                resultaatZwart.push(db.WINST);
            }
        }
        return resultaatZwart.join("");
    }
}
