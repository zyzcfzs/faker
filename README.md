# Faker Studio

Explore [Faker.js](https://fakerjs.dev/) in the browser, try individual calls, and export repeatable mock datasets. The app is static HTML, CSS and JavaScript ES modules. No package installation, build, backend or API key is required.

## Publish on GitHub Pages

1. Extract the ZIP. The folder containing `index.html` is the site root.
2. Commit its **contents** to the root of the `main` branch in your GitHub repository. Include `.nojekyll`, `assets/`, `js/` and the complete `vendor/` tree. The bundled fallback contains many small modules, so a Git client is convenient.
3. In the repository, open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select **main** and **/(root)**, then **Save**.
5. Open the URL shown in Pages after deployment finishes. A typical project URL is `https://YOUR-USERNAME.github.io/YOUR-REPOSITORY/`.

Relative paths work at the domain root and under a repository path. For a `/docs` deployment, place the same contents under `docs/` and choose **/docs** as the publishing folder.

[GitHub Pages publishing source guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Run locally

From the extracted folder, start any static HTTP server. For example, with Python installed, run

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

On Windows, `py -m http.server 8000 --bind 127.0.0.1` also works. Open [http://127.0.0.1:8000/](http://127.0.0.1:8000/). Direct `file://` navigation cannot reliably load ES modules or module workers. Use a modern browser with module worker support.

## Generate data

- **Playground** opens on `faker.person.fullName()` with ten rows and seed `1234`. Type a function, module or qualified path into the search field. Expand a module or choose **Show more** to browse longer lists.
- Select a function to run the example. Click the signature beneath the title or the code icon beside Parameters to inspect the available signatures. **View docs** opens the corresponding Faker API documentation.
- Leave optional inputs blank to use Faker's defaults. Asterisks mark required fields. Inputs for arrays and complex values accept JSON. For a range, try `{"min":2,"max":5}`.
- Choose **1**, **10**, **50**, **100** or **1000** rows, set the seed, and click **Generate**. The shuffle button beside the seed generates a new seed and runs the configuration. Changing the locale also regenerates.
- **Dataset Builder** starts with `id`, `fullName`, `email`, `city` and `createdAt`. Rename fields, select methods, edit each column's arguments, reorder or remove columns, and generate. Select a sidebar method to append it as a column. Names must be unique and nonempty. Each cell invokes its own method, so email addresses and names are independent.
- **Share** copies the current configuration link. The URL fragment stores the active mode, function and arguments or ordered schema, locale, seed, count, format, and SQL table name. Custom arguments are restored for review. Click **Generate** to run them. Generated rows stay out of the link. Avoid sensitive inputs in URLs, and check long links after sending because messaging clients can truncate them.
- Favorites, recent functions and an explicit theme choice use local storage when available. The initial theme follows your system. The app does not send generated records to a server.

## Raw JSON arguments

Enable **Raw JSON args** for an array of positional arguments. An empty array invokes the method without arguments. A single options object goes inside an array. Use raw mode for empty strings, explicit nulls, primitive overloads and shapes that the form cannot represent.

| Method | Example argument array |
| --- | --- |
| `person.fullName` | `[{"firstName":"Alex","sex":"female"}]` |
| `number.int` | `[25]` or `[{"min":10,"max":25}]` |
| `date.between` | `[{"from":"2025-01-01","to":"2025-12-31"}]` |
| `helpers.arrayElements` | `[["red","blue","green"],2]` |
| `helpers.multiple` | `[{"$faker":"number.int","args":[{"min":1,"max":6}]},{"count":4}]` |
| `internet.password` | `[{"length":12,"pattern":{"$regex":"[a-zA-Z0-9]"}}]` |
| `number.bigInt` | `[{"min":{"$bigint":"9007199254740993"},"max":{"$bigint":"9007199254741993"}}]` |

Special values use tagged JSON objects. `{"$faker":"person.firstName"}` supplies a callback that calls a discovered method. Optional `args` supplies its fixed arguments. The callback ignores arguments passed by the calling helper. Arbitrary JavaScript is never evaluated. Other tags are `$date` for an ISO string, `$undefined` with value `true`, `$regex` with optional `flags`, `$bigint` for decimal strings, and `$exponential` for Faker distributor options. Wrap a literal object in `{"$literal": ...}` to suppress tag interpretation.

## Output

| View | Copy | Download |
| --- | --- | --- |
| Table | Tab-separated rows with headings | CSV |
| JSON | Array of values or dataset objects | JSON |
| CSV | Header and comma-separated rows | CSV |
| SQL | One multi-row INSERT statement | SQL |

Click a table cell to inspect its full value. The copy icon at the end of each row copies the single value or the complete dataset record. A **previous run** label indicates that the visible results predate a configuration edit. Generate again before exporting the edited settings.

Dates become ISO strings. BigInts become decimal strings to preserve precision. Undefined results become JSON nulls, empty CSV cells or SQL NULLs. Nested objects and arrays remain structured in JSON and become JSON text in CSV and SQL. CSV fields containing quotes, commas or line breaks are quoted and embedded quotes are doubled. When importing untrusted CSV into a spreadsheet, treat values as text to avoid formula interpretation. SQL uses double-quoted identifiers and escaped string literals. Review the statement for your database dialect and create its destination table before use.

Runs are limited to 1,000 rows and 50 columns. A worker time limit of eight seconds and a five-million-character limit on accumulated cell data and names protect the interface. Table previews show 50 rows per page. Code previews can be shortened at 48,000 characters. Copy and Download use the complete successful run.

## Reproducibility and loading

Faker Studio pins `@faker-js/faker` to **10.6.0** and loads the [ESM bundle](https://esm.sh/@faker-js/faker@10.6.0/es2022/faker.bundle.mjs) inside a module worker. If the CDN fails, is offline, or takes longer than 3.5 seconds, the worker switches to the included copy of the same release and displays a notice. If neither source loads, check HTTP serving, the `vendor/faker/` files and any restrictions on module workers, then choose **Retry**. A local HTTP server can run the extracted project without internet. Visiting GitHub Pages for the first time requires access to the host.

The engine calls `faker.seed(seed)` once per run and sets `faker.setDefaultRefDate` to **2026-01-01 00:00 UTC**. Supply `refDate` to override this for supported methods. Use the same locale, version, arguments and column order to repeat results. Prefer ISO timestamps with an explicit UTC offset for cross-time-zone sharing. Direct calls to `faker.seed()` without a seed or resetting the reference date can deliberately reintroduce randomness or wall-clock time. Locale coverage depends on Faker's data. Missing entries and invalid arguments appear as actionable errors.

## Keyboard controls

| Key | Action |
| --- | --- |
| `/` | Focus search and open the sidebar |
| `↑` / `↓` | Navigate the list |
| `Enter` | Choose the focused result or first search match |
| `Ctrl + Enter` / `⌘ + Enter` | Generate |
| `Esc` | Clear search or close the active dialog or drawer |
| `?` | Show shortcuts |

## Code and tests

- `js/worker.js` loads Faker. `js/engine.js` walks the instance and its prototypes at runtime, discovers locales, invokes bound methods and normalizes results.
- `js/metadata.js` contains advisory signatures derived from the pinned package's TypeScript declarations. Bound JavaScript functions frequently hide parameter names. The metadata improves forms without limiting discovery. Unknown methods use reflection plus raw arguments.
- `js/app.js` coordinates the workspace. `library.js`, `params.js`, `builder.js`, `state.js`, `output.js` and `format.js` implement the controls and export pipeline.
- Optional maintenance tests run with Node.js 24 using `node --test tests/engine.test.mjs`. They cover every discovered method, seeded examples, locale selection, links, schema generation and export escaping. Faker may print a deprecation warning while testing its legacy image method.
- When upgrading, update the CDN pin, fallback package and license, version labels, parameter hints and regression expectations together.

## Included third-party material

Faker.js 10.6.0 and the declaration-derived hints are covered by the [Faker license](vendor/faker/LICENSE). [Inter](assets/inter-LICENSE.txt) and [JetBrains Mono](assets/jetbrains-mono-LICENSE.txt) are bundled as Latin variable fonts under the SIL Open Font License. [Lucide icons](assets/lucide-LICENSE.txt) include ISC and MIT notices. Faker Studio is an independent interface for [Faker.js](https://fakerjs.dev/).
