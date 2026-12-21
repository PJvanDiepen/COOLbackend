/*
Fixed the `rowNumber` error in `api.js`.

**Changes**

- Build the ranked subquery using Knex.
- Added an endpoint query regression test.

**Verification**

- `node --test test\laatste-uitslag.test.js` passed.
 */

const test = require("node:test");
const assert = require("node:assert/strict");
const Knex = require("knex");
const { Model } = require("objection");
const Persoon = require("../models/persoon");

test("laatste uitslag endpoint builds the ranked results query", async () => {
    const knex = Knex({ client: "mysql" });
    Model.knex(knex);
    let handler;
    require("../api")({
        get(path, callback) {
            if (path === "/personen/laatste/uitslag") handler = callback;
        }
    });

    const query = Persoon.query;
    Persoon.query = function () {
        const builder = query.call(this);
        builder.then = (resolve, reject) => {
            try {
                resolve(builder.toKnexQuery().toSQL());
            } catch (error) {
                reject(error);
            }
        };
        return builder;
    };
    try {
        const ctx = {};
        await handler(ctx);
        assert.match(ctx.body.sql, /row_number\(\) over \(partition by `u`\.`knsbNummer` order by `u`\.`datum` desc\) as `volgorde`/i);
        assert.match(ctx.body.sql, /left join `laatste_uitslag` as `u`/i);
        assert.match(ctx.body.sql, /left join `interne` on `interne`\.`knsbNummer` = `p`\.`knsbNummer`/i);
        assert.match(ctx.body.sql, /left join `rol` on `rol`\.`knsbNummer` = `p`\.`knsbNummer`/i);
        assert.match(ctx.body.sql, /`interne`\.`rol`, `g`\.`mutatieRechten`, `u`\.`datum`, `rol`\.`teamCode`, `rol`\.`rol`/i);
        assert.deepEqual(ctx.body.bindings, [0, "", "a", "o", 0, "2627", "int", 0, "2627", "rol", 1]);
    } finally {
        Persoon.query = query;
        await knex.destroy();
    }
});

/*

Ja. Je kunt de `row_number`-expressie ook met `raw` selecteren en de rest via Objection opbouwen:

    ```js
.with("laatste_uitslag", function (qb) {
    qb.from("uitslag as u")
        .select("u.*", Persoon.knex().raw(
            "row_number() over (partition by ?? order by ?? desc) as ??",
            ["u.knsbNummer", "u.datum", "volgorde"]
        ))
        .where("u.clubCode", 0)
        .whereNotIn("u.resultaten", ["", "a", "o"]);
})
```

Hiermee is `.rowNumber()` op de Objection-querybuilder niet nodig. Ik heb de code niet aangepast.
 */