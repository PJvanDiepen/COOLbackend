use waagtoren;

-- Personen zonder ingevulde resultaten blijven zichtbaar. 
-- De partijdatum krijgt voorrang op de rondedatum; lege of uitsluitend uit spaties bestaande `resultaten` tellen niet mee. 
-- De query vereist ondersteuning voor `ROW_NUMBER()`.

WITH laatste_uitslag AS (SELECT u.*,
                                COALESCE(u.datum, r.datum) AS speelDatum,
                                ROW_NUMBER() OVER (
                                    PARTITION BY u.knsbNummer
                                    ORDER BY COALESCE(u.datum, r.datum) DESC,
                                        u.seizoen DESC, u.teamCode, u.rondeNummer DESC
                                    )                      AS volgorde
                         FROM uitslag u
                                  JOIN ronde r ON r.clubCode = u.clubCode
                             AND r.seizoen = u.seizoen
                             AND r.teamCode = u.teamCode
                             AND r.rondeNummer = u.rondeNummer
                         WHERE u.clubCode = 0
                           AND NULLIF(TRIM(u.resultaten), '') IS NOT NULL)
SELECT p.*,
       s.*,
       g.mutatieRechten,
       g.datumEmail,
       u.seizoen AS laatsteSeizoen,
       u.speelDatum,
       u.resultaten
FROM persoon p
         LEFT JOIN laatste_uitslag u ON u.knsbNummer = p.knsbNummer
    AND u.volgorde = 1
         LEFT JOIN speler s ON s.clubCode = u.clubCode
    AND s.seizoen = u.seizoen
    AND s.teamCode = u.teamCode
    AND s.knsbNummer = p.knsbNummer
         LEFT JOIN gebruiker g ON g.knsbNummer = p.knsbNummer
ORDER BY p.naam;

-- `ROW_NUMBER()` geeft de uitslagen **per persoon** een volgnummer, vanaf 1:
-- + `PARTITION BY u.knsbNummer` begint opnieuw bij 1 voor iedere persoon.
-- + `ORDER BY ... DESC` zet de meest recente speeldatum eerst. Bij gelijke datums bepalen seizoen, teamcode en rondenummer de volgorde.
-- + `u.volgorde = 1` selecteert vervolgens de meest recente uitslag van die persoon.
-- Door de `LEFT JOIN` blijven ook personen zonder ingevulde uitslag in het resultaat staan.


WITH laatste_uitslag AS (SELECT u.*,
                                ROW_NUMBER() OVER (
                                    PARTITION BY u.knsbNummer
                                    ORDER BY u.datum DESC, 
                                        u.seizoen DESC, u.teamCode, u.rondeNummer DESC
                                    )                      AS volgorde
                         FROM uitslag u
                                  JOIN ronde r ON r.clubCode = u.clubCode
                             AND r.seizoen = u.seizoen
                             AND r.teamCode = u.teamCode
                             AND r.rondeNummer = u.rondeNummer
                         WHERE u.clubCode = 0
                           AND NULLIF(TRIM(u.resultaten), '') IS NOT NULL)
SELECT p.*,
       s.clubCode, s.seizoen, s.teamCode, nhsbTeam, knsbTeam, interneRating, rol,
       g.mutatieRechten,
       g.datumEmail,
       u.seizoen AS laatsteSeizoen,
       u.datum,
       u.resultaten
FROM persoon p
         LEFT JOIN laatste_uitslag u ON u.knsbNummer = p.knsbNummer
    AND u.volgorde = 1
         LEFT JOIN speler s ON s.clubCode = u.clubCode
    AND s.seizoen = u.seizoen
    AND s.teamCode = u.teamCode
    AND s.knsbNummer = p.knsbNummer
         LEFT JOIN gebruiker g ON g.knsbNummer = p.knsbNummer
ORDER BY p.naam;

WITH 
laatste_uitslag AS
         (SELECT u.*,
                 ROW_NUMBER() OVER (
                     PARTITION BY u.knsbNummer
                     ORDER BY u.datum DESC )
                     AS volgorde
          FROM uitslag u
          WHERE u.clubCode = 0
            AND NULLIF(TRIM(u.resultaten), '') IS NOT NULL)
SELECT p.*,
       s.clubCode, s.seizoen, s.teamCode, nhsbTeam, knsbTeam, knsbRating, rol,
       g.mutatieRechten,
       u.datum, u.resultaten, u.seizoen AS laatsteSeizoen
FROM persoon p
         LEFT JOIN laatste_uitslag u ON u.knsbNummer = p.knsbNummer
    AND u.volgorde = 1
         LEFT JOIN speler s ON s.clubCode = u.clubCode
    AND s.seizoen = u.seizoen
    AND s.teamCode = u.teamCode
    AND s.knsbNummer = p.knsbNummer
         LEFT JOIN gebruiker g ON g.knsbNummer = p.knsbNummer
ORDER BY p.naam;


WITH 
laatste_uitslag AS
         (SELECT u.*,
                 ROW_NUMBER() OVER (
                     PARTITION BY u.knsbNummer
                     ORDER BY u.datum DESC )
                     AS volgorde
          FROM uitslag u
          WHERE u.clubCode = 0
            AND u.resultaten not in ("", "a", "o"))
SELECT p.*,
       s.clubCode, s.seizoen, s.teamCode, nhsbTeam, knsbTeam, knsbRating, rol,
       g.mutatieRechten,
       u.datum, u.resultaten, u.seizoen AS laatsteSeizoen
FROM persoon p
         LEFT JOIN laatste_uitslag u ON u.knsbNummer = p.knsbNummer
    AND u.volgorde = 1
         LEFT JOIN speler s ON s.clubCode = u.clubCode
    AND s.seizoen = u.seizoen
    AND s.teamCode = u.teamCode
    AND s.knsbNummer = p.knsbNummer
         LEFT JOIN gebruiker g ON g.knsbNummer = p.knsbNummer
ORDER BY p.naam;

-- Ja, met een `LATERAL`-join (bijvoorbeeld MySQL 8.0.14+):
-- Bij gelijke datums is de gekozen uitslag, net als bij de oorspronkelijke query, niet vast bepaald. 
-- Voeg eventueel een unieke kolom toe aan de `ORDER BY` als tie-breaker.

-- In jouw query zoekt de subquery dus **per persoon** naar de nieuwste passende uitslag. 
-- Door `ORDER BY u.datum DESC LIMIT 1` krijg je maximaal één uitslag per persoon. 
-- Zonder `LATERAL` kan de subquery in deze positie niet naar `p.knsbNummer` verwijzen.

-- `LEFT JOIN LATERAL` combineert twee eigenschappen:

-- **`LATERAL`**: de subquery mag verwijzen naar een rij uit een eerdere tabel, zoals `p.knsbNummer`.
-- **`LEFT JOIN`**: ook als de subquery geen rij vindt, blijft de persoon in het resultaat; de kolommen van `u` zijn dan `NULL`.


SELECT p.*,
       s.clubCode,
       s.seizoen,
       s.teamCode,
       s.nhsbTeam,
       s.knsbTeam,
       s.knsbRating,
       s.rol,
       g.mutatieRechten,
       u.datum,
       u.resultaten,
       u.seizoen AS laatsteSeizoen
FROM persoon p
         LEFT JOIN LATERAL (
    SELECT u.*
    FROM uitslag u
    WHERE u.knsbNummer = p.knsbNummer
      AND u.clubCode = 0
      AND NULLIF(TRIM(u.resultaten), '') IS NOT NULL
    ORDER BY u.datum DESC
    LIMIT 1
    ) u ON TRUE
         LEFT JOIN speler s ON s.clubCode = u.clubCode
    AND s.seizoen = u.seizoen
    AND s.teamCode = u.teamCode
    AND s.knsbNummer = p.knsbNummer
         LEFT JOIN gebruiker g ON g.knsbNummer = p.knsbNummer
ORDER BY p.naam;

-- TODO nhsbTeam en knsbTeam vervangen

-- with laatste_seizoen, knsb, nhsb, interne_competitie om alle velden te verzamelen

-- deze is geschikt voor 3 rollen
WITH spelers AS (SELECT s.*,
                        ROW_NUMBER() OVER (
                            PARTITION BY s.knsbNummer
                            ORDER BY s.rol
                            ) AS rollen
                 FROM speler s
                 WHERE s.clubCode = @club AND s.seizoen = @seizoen AND s.rol = "rol")
SELECT p.*,
       s1.rol      AS speler1_rol,
       s1.teamCode AS speler1_team,
       s2.rol      AS speler2_rol,
       s2.teamCode AS speler2_team,
       s3.rol      AS speler3_rol,
       s3.teamCode AS speler3_team
FROM persoon p
         LEFT JOIN spelers s1 ON s1.knsbNummer = p.knsbNummer AND s1.rollen = 1
         LEFT JOIN spelers s2 ON s2.knsbNummer = p.knsbNummer AND s2.rollen = 2
         LEFT JOIN spelers s3 ON s3.knsbNummer = p.knsbNummer AND s3.rollen = 3
ORDER BY p.naam;

-- experiment 1 uitkleden

WITH 
laatste AS
   (SELECT *, ROW_NUMBER() OVER (PARTITION BY knsbNummer ORDER BY datum DESC) AS volgorde
	FROM uitslag  WHERE clubCode = 0 AND resultaten not in ("", "a", "o"))
SELECT p.*,
       s.clubCode, s.seizoen, s.teamCode, nhsbTeam, knsbTeam, knsbRating, rol,
       g.mutatieRechten,
       laatste.datum
FROM persoon p
         LEFT JOIN laatste ON laatste.knsbNummer = p.knsbNummer
    AND laatste.volgorde = 1
         LEFT JOIN speler s ON s.clubCode = 0
    AND s.seizoen = "2627"
    AND s.teamCode = "int"
    AND s.knsbNummer = p.knsbNummer
         LEFT JOIN gebruiker g ON g.knsbNummer = p.knsbNummer
ORDER BY p.naam;

-- experiment 2 

WITH 
laatste AS
   (SELECT *, ROW_NUMBER() OVER (PARTITION BY knsbNummer ORDER BY datum DESC) AS volgorde
	FROM uitslag  WHERE clubCode = 0 AND resultaten not in ("", "a", "o")),
interne AS
   (SELECT *
    FROM speler  WHERE clubCode = 0 AND seizoen = "2627" AND teamCode = "int"),
rol AS
   (SELECT *
    FROM speler  WHERE clubCode = 0 AND seizoen = "2627" AND teamCode = "rol")
SELECT p.*,
       interne.clubCode, interne.seizoen, interne.teamCode, interne.nhsbTeam, interne.knsbTeam, interne.knsbRating, interne.rol,
       g.mutatieRechten,
       laatste.datum,
       rol.teamCode, rol.rol
FROM persoon p
	LEFT JOIN laatste ON laatste.knsbNummer = p.knsbNummer AND laatste.volgorde = 1
    LEFT JOIN interne ON interne.knsbNummer = p.knsbNummer
    LEFT JOIN rol ON rol.knsbNummer = p.knsbNummer
    LEFT JOIN gebruiker g ON g.knsbNummer = p.knsbNummer
ORDER BY p.naam;

insert into team (clubCode, seizoen, teamCode, reglement, maand, jaar, bond, poule, omschrijving, borden, teamleider) values
(0, "2627", "rol", 0, 0, 0, "", "", "rol = a, b of s", 0, 0);
insert into team (clubCode, seizoen, teamCode, reglement, maand, jaar, bond, poule, omschrijving, borden, teamleider) values
(0, "2627", "n0", 0, 0, 0, "", "", 'NHSB bij andere schaakvereniging', 0, 0);
update team set omschrijving = "rol = a, b of s" where clubCode = 0 and seizoen = "2627" and teamCode = "rol";
update team set omschrijving = "NHSB Top" where clubCode = 0 and seizoen = "2627" and teamCode = "n1";
select * from team where clubCode = 0 and seizoen = "2627";

insert into speler (clubCode, seizoen, teamCode, nhsbTeam, knsbTeam, knsbNummer, knsbRating, datum, interneRating, intern1, intern2, intern3, intern4, intern5, rol) values
(0, "2627", "rol", "", "", 6212404, 1752, '2026-09-01', 1752, "", "", "", "", "", "b");
insert into speler (clubCode, seizoen, teamCode, nhsbTeam, knsbTeam, knsbNummer, knsbRating, datum, interneRating, intern1, intern2, intern3, intern4, intern5, rol) values
(0, "2627", "4", "", "", 6212404, 1752, '2026-09-01', 1752, "", "", "", "", "", "t");
insert into speler (clubCode, seizoen, teamCode, nhsbTeam, knsbTeam, knsbNummer, knsbRating, datum, interneRating, intern1, intern2, intern3, intern4, intern5, rol) values
(0, "2627", "n4", "", "", 6212404, 1752, '2026-09-01', 1752, "", "", "", "", "", "v");

insert into speler (clubCode, seizoen, teamCode, nhsbTeam, knsbTeam, knsbNummer, knsbRating, datum, interneRating, intern1, intern2, intern3, intern4, intern5, rol) values
(0, "2627", "rol", "", "", 97, 0, '2026-09-01', 0, "", "", "", "", "", "o");

select * from speler where clubCode = 0 and seizoen = "2627" and knsbNummer = 6212404; -- and teamCode = "rol";  
delete from speler where clubCode = 0 and seizoen = "2627" and knsbNummer = 6212404 and teamCode = "rol";  
update speler set rol = "w" where clubCode = 0 and seizoen = "2627" and knsbNummer = 6212404 and teamCode = "int";  
