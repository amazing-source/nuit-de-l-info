#!/usr/bin/env node
// GreenSkill : repérage rapide des anti-patterns, sans IA et sans dépendance.
// Le modèle ne lit ensuite que les lignes signalées : c'est ce qui rend le skill sobre.
//
// Usage : node scan.mjs [chemins…] [--changed] [--min low|medium|high] [--max N] [--json] [--all]
// Par défaut, les tests, benchmarks, exemples et docs sont ignorés : ils ne tournent pas en production.
// --all les inclut.

import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, extname, relative, resolve, basename } from 'node:path';
import { execSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';

const t0 = performance.now();

// ---------- arguments ----------
const argv = process.argv.slice(2);
const opt = { paths: [], changed: false, min: 'low', max: 20, json: false, all: false };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--changed') opt.changed = true;
  else if (a === '--all') opt.all = true;
  else if (a === '--json') opt.json = true;
  else if (a === '--min') opt.min = argv[++i];
  else if (a === '--max') opt.max = Number(argv[++i]);
  else if (a === '-h' || a === '--help') {
    console.log('node scan.mjs [chemins…] [--changed] [--min low|medium|high] [--max N par règle] [--json]');
    process.exit(0);
  } else opt.paths.push(a);
}
if (opt.paths.length === 0) opt.paths.push('.');
const SEV_RANK = { low: 1, medium: 2, high: 3 };

// ---------- fichiers ----------
const IGNORED_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', 'out', '.next', '.nuxt', '.svelte-kit', 'coverage',
  'vendor', '__pycache__', '.venv', 'venv', 'env', 'target', 'bin', 'obj', '.turbo', '.cache',
  '.idea', '.vscode', '.claude', 'site-packages', '.pytest_cache', '.mypy_cache', 'migrations',
]);
const LANG_BY_EXT = {
  '.js': 'js', '.mjs': 'js', '.cjs': 'js', '.jsx': 'js', '.ts': 'js', '.tsx': 'js', '.mts': 'js', '.cts': 'js',
  '.vue': 'js', '.svelte': 'js',
  '.py': 'py', '.cs': 'cs', '.java': 'java', '.kt': 'java', '.php': 'php',
};
const ASSET_EXT = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.tif', '.tiff', '.webp', '.avif',
  '.glb', '.gltf', '.hdr', '.exr', '.mp4', '.mov', '.webm', '.wav', '.mp3', '.ogg', '.ttf', '.otf', '.woff',
]);
const MAX_FILE_BYTES = 1_000_000;
const NON_PROD_DIRS = new Set([
  'test', 'tests', '__tests__', '__mocks__', 'spec', 'specs', 'e2e', 'fixtures', '__fixtures__',
  'benchmark', 'benchmarks', 'bench', 'example', 'examples', 'docs', 'doc', 'demo', 'demos', 'stories',
]);
const NON_PROD_FILE = /\.(test|spec|bench|stories)\.[cm]?[jt]sx?$|(^|[\\/])(test_[^\\/]*|[^\\/]*_test)\.py$|Tests?\.cs$|Test\.java$/;

function walk(p, out) {
  let st;
  try { st = statSync(p); } catch { return; }
  if (st.isDirectory()) {
    const isRoot = resolve(p) === resolve('.') || opt.paths.some((q) => resolve(q) === resolve(p));
    if (!isRoot && (IGNORED_DIRS.has(basename(p)) || (!opt.all && NON_PROD_DIRS.has(basename(p).toLowerCase())))) return;
    for (const e of readdirSync(p)) walk(join(p, e), out);
  } else if (opt.all || !NON_PROD_FILE.test(p)) out.push({ path: p, size: st.size });
}

let files = [];
if (opt.changed) {
  try {
    const list = execSync('git diff --name-only HEAD && git ls-files --others --exclude-standard', { encoding: 'utf8' });
    for (const f of new Set(list.split(/\r?\n/).filter(Boolean))) if (existsSync(f)) files.push({ path: f, size: statSync(f).size });
  } catch { console.error('--changed : pas de dépôt git ici, analyse complète.'); }
}
if (!opt.changed || files.length === 0) for (const p of opt.paths) walk(p, files);

// ---------- règles ----------
// ctx : 'any' partout ; 'hot' dans une boucle, un callback d'itération ou une boucle d'image ;
//       'loop' seulement dans for/while (pas .map) ; 'frame' seulement dans useFrame/rAF ;
//       'nested' : 'hot' mais pas sur la ligne d'en-tête elle-même (vraie imbrication).
// raw : tester la ligne brute (chaînes comprises), sinon la ligne nettoyée (chaînes vidées, commentaires ôtés).
// ref : fichier de références/ à charger.
const R = (id, langs, sev, res, ctx, re, msg, ref, extra = {}) => ({ id, langs, sev, res, ctx, re, msg, ref, ...extra });

// Python : faux positifs relevés sur un projet open source (testhunch, section 9 du rapport) et écartés ici, sans IA.
// - « if x in conteneur » n'est pas une recherche lente quand le conteneur est un dictionnaire ou un ensemble
//   (table de hachage) : on regarde comment ce nom est défini ou annoté dans le fichier ;
// - « tampon += b'…' » n'est pas une concaténation coûteuse quand le tampon est un bytearray (il grandit sur place).
const PY_HASH_VALUE = String.raw`(?:\{|(?:set|dict|frozenset|defaultdict|Counter|OrderedDict)\s*\()`;
const PY_HASH_TYPE = String.raw`(?:dict|set|frozenset|Dict|Set|FrozenSet|Mapping|MutableMapping|AbstractSet|defaultdict|Counter)\b`;
function pyConstantLookup(code, i) {
  const m = /\bin\s+([a-z_]\w*)\s*:/.exec(code[i]);
  if (!m) return false;
  const assigned = new RegExp(String.raw`\b${m[1]}\s*(?::[^=]*)?=\s*${PY_HASH_VALUE}`);
  const annotated = new RegExp(String.raw`\b${m[1]}\s*:\s*${PY_HASH_TYPE}`);
  return code.some((line) => assigned.test(line) || annotated.test(line));
}
function pyBytearrayAppend(code, i) {
  const m = /\b([a-z_]\w*)\s*\+=/.exec(code[i]);
  return !!m && code.some((line) => new RegExp(String.raw`\b${m[1]}\s*(?::[^=]*)?=\s*bytearray\s*\(`).test(line));
}

const RULES = [
  // --- JavaScript / TypeScript ---
  // await de lecture de flux, d'attente ou d'itérateur : séquentiel par nature, pas un N+1.
  R('js-await-loop', ['js'], 'high', 'Réseau/E-S', 'loop', /\bawait\b/, 'await séquentiel dans une boucle : N allers-retours au lieu d\'un lot ou de Promise.all', 'js-ts', { skipHeader: /\bfor\s+await\b/, unless: /\bawait\s+([\w.]+\.)?(read|next|sleep|delay|wait\w*|setTimeout|setImmediate|nextTick|tick|once|lock|acquire)\s*\(|\bawait\s+new\s+Promise\b|\bawait\s+(null|undefined|Promise\.resolve\(\s*\))/ }),
  R('js-net-loop', ['js'], 'high', 'Réseau/E-S', 'hot', /(?<![\w.])fetch\s*\(|\baxios(\.(get|post|put|patch|delete|head|request))?\s*\(|\b(ky|got)(\.(get|post|put|patch|delete))?\s*\(|\.from\s*\(\s*(['"`])\s*\6\s*\)\s*\.(select|insert|update|upsert|delete)\b|\bsupabase\s*\.\s*(from|rpc)\s*\(|\.(findOne|findById|findUnique|findFirst|findMany)\s*\(|\b(db|pool|knex|sql|prisma)\.(query|execute|\$queryRaw)\s*\(/, 'appel réseau ou base de données dans une boucle (N+1)', 'js-ts', { unless: /^\s*(async\s+)?fetch\s*\([^)]*\)\s*\{/ }),
  R('js-sync-io-loop', ['js'], 'high', 'E-S', 'hot', /\b(readFileSync|writeFileSync|appendFileSync|existsSync|statSync|readdirSync)\s*\(/, 'E/S disque synchrone répétée dans une boucle', 'js-ts'),
  // un tableau littéral de quelques constantes (['a', 'b'].includes(x)) n'est pas un O(n²)
  R('js-lookup-loop', ['js'], 'medium', 'CPU', 'nested', /\.(includes|indexOf|lastIndexOf|find|findIndex|some|filter)\s*\(/, 'recherche linéaire dans une boucle : O(n²), construire un Set/Map une fois', 'js-ts', { unlessCode: /\]\s*\.(includes|indexOf|some)\s*\(|\.(includes|indexOf|lastIndexOf)\s*\(\s*['"`]/ }),
  R('js-sort-loop', ['js'], 'medium', 'CPU', 'nested', /\.(sort|toSorted)\s*\(/, 'tri répété dans une boucle', 'js-ts'),
  R('js-spread-accumulate', ['js'], 'medium', 'CPU/Mémoire', 'hot', /\b(\w+)\s*=\s*[[{]\s*\.\.\.\1\b|\.\.\.(acc|memo|prev|result|res|obj|map|out)\b\s*,/, 'copie de l\'accumulateur à chaque tour (spread) : O(n²) en temps et en mémoire', 'js-ts'),
  R('js-regex-loop', ['js'], 'medium', 'CPU', 'hot', /\bnew\s+RegExp\s*\(/, 'expression régulière recompilée à chaque tour', 'js-ts'),
  R('js-json-clone', ['js'], 'medium', 'CPU/Mémoire', 'any', /JSON\.parse\s*\(\s*JSON\.stringify\s*\(/, 'copie profonde par JSON : coûteuse, souvent inutile', 'js-ts'),
  R('js-str-concat-loop', ['js'], 'low', 'CPU/Mémoire', 'loop', /\w\s*\+=\s*(['"`]|String\s*\()/, 'concaténation de chaînes en boucle (moins grave en JS grâce aux ropes, mais à vérifier sur gros volumes)', 'js-ts'),
  R('js-dom-query-loop', ['js'], 'low', 'Front/CPU', 'hot', /document\.(querySelector(All)?|getElementById|getElementsBy\w+)\s*\(/, 'requête DOM répétée dans une boucle', 'js-ts'),
  R('js-layout-thrash', ['js'], 'medium', 'Front/CPU', 'hot', /\.(offset(Width|Height|Top|Left)|client(Width|Height)|scroll(Top|Height|Width))\b|\.getBoundingClientRect\s*\(|\bgetComputedStyle\s*\(/, 'lecture de mise en page dans une boucle ou à chaque image (layout forcé)', 'js-ts'),
  R('js-console-hot', ['js'], 'low', 'E-S', 'frame', /\bconsole\.(log|debug|info|table)\s*\(/, 'console.log à chaque image', 'js-ts'),
  R('js-heavy-import', ['js'], 'medium', 'Front/bundle', 'any', /^\s*import\s+(\*\s+as\s+\w+|\w+)\s+from\s+['"](lodash|moment|rxjs|date-fns|@mui\/icons-material|antd|@fortawesome\/[\w-]+)['"]|require\s*\(\s*['"](lodash|moment)['"]\s*\)/, 'import global d\'une grosse bibliothèque : tout part dans le bundle', 'front-assets', { raw: true }),
  R('js-polling', ['js'], 'low', 'Réseau', 'any', /\bsetInterval\s*\(/, 'minuterie permanente : polling ? (préférer un événement, ou suspendre quand l\'onglet est caché)', 'js-ts'),

  // --- React / three.js / React Three Fiber ---
  R('r3f-alloc-frame', ['js'], 'high', 'Mémoire (GC)', 'frame', /\bnew\s+(THREE\.)?(Vector[234]|Quaternion|Matrix[34]|Euler|Color|Box3|Sphere|Ray|Raycaster|Plane|Object3D|Clock|Frustum)\s*\(/, 'allocation à chaque image : ramasse-miettes et saccades', 'react-three'),
  R('r3f-setstate-frame', ['js'], 'high', 'CPU', 'frame', /(?<![\w.])set[A-Z]\w*\s*\(|\.setState\s*\(/, 'setState à chaque image : re-rendu React 60 fois par seconde', 'react-three'),
  R('r3f-resource-in-render', ['js'], 'medium', 'Mémoire/GPU', 'any', /\bnew\s+(THREE\.)?\w*(Geometry|Material|Texture|TextureLoader|GLTFLoader|WebGLRenderTarget)\s*\(/, 'géométrie/matériau/texture créé dans un composant : recréé à chaque rendu, jamais libéré', 'react-three', { needsIndent: true, inComponent: true, unless: /useMemo|useLoader|useTexture|useGLTF|useState\s*\(\s*\(\)/ }),
  R('r3f-resource-frame', ['js'], 'high', 'Mémoire/GPU', 'frame', /\bnew\s+(THREE\.)?\w*(Geometry|Material|Texture)\s*\(/, 'ressource GPU créée à chaque image', 'react-three'),

  // --- Python ---
  R('py-net-loop', ['py'], 'high', 'Réseau', 'hot', /\b(requests|httpx|session|client|s)\.(get|post|put|patch|delete|request)\s*\(|\burlopen\s*\(/, 'appel HTTP dans une boucle (N+1)', 'python'),
  R('py-db-loop', ['py'], 'high', 'E-S/BD', 'hot', /\b(cursor|cur|conn|db|session|connection)\.(execute|query)\s*\(|\.objects\.(get|filter|all|exclude)\s*\(|\.query\.(get|filter|filter_by)\s*\(/, 'requête base de données dans une boucle (N+1)', 'python'),
  R('py-open-loop', ['py'], 'medium', 'E-S', 'hot', /\bopen\s*\(/, 'fichier ouvert et fermé à chaque tour', 'python'),
  R('py-pandas-loop', ['py'], 'high', 'CPU/Mémoire', 'hot', /\bpd\.concat\s*\(|\.append\s*\(\s*\{|\bdf\w*\.append\s*\(|\.loc\[[^\]]+\]\s*=/, 'DataFrame agrandi dans une boucle : copie complète à chaque tour', 'python'),
  R('py-iterrows', ['py'], 'medium', 'CPU', 'any', /\.(iterrows|itertuples)\s*\(|\.apply\s*\(\s*lambda/, 'itération ligne à ligne sur un DataFrame : vectoriser', 'python'),
  R('py-str-concat-loop', ['py'], 'medium', 'CPU/Mémoire', 'loop', /\w\s*\+=\s*[fbrFBR]*['"]|\b(\w+)\s*=\s*\1\s*\+\s*[fbrFBR]*['"]/, 'concaténation de chaînes en boucle : utiliser une liste puis "".join()', 'python', { skipIf: pyBytearrayAppend }),
  R('py-lookup-loop', ['py'], 'medium', 'CPU', 'nested', /\bif\b.*\bin\s+[a-z_]\w*\s*:|\.index\s*\(|\.count\s*\(/, 'test d\'appartenance ou recherche dans une boucle : O(n²) si c\'est une liste', 'python', { skipIf: pyConstantLookup }),
  // « for x in re.findall(…) » : l'appel est fait une seule fois, c'est son résultat qu'on parcourt.
  R('py-regex-loop', ['py'], 'low', 'CPU', 'hot', /\bre\.(compile|match|search|sub|findall|fullmatch|split|finditer)\s*\(/, 'regex dans une boucle : précompiler hors de la boucle', 'python', { unlessCode: /\bin\s+re\.\w+\s*\(/ }),
  R('py-read-all', ['py'], 'low', 'Mémoire', 'any', /\.(readlines|read)\s*\(\s*\)|\.fetchall\s*\(\s*\)/, 'tout charger en mémoire : itérer ou paginer si le volume est grand', 'python'),
  R('py-sleep-poll', ['py'], 'low', 'CPU/Réseau', 'loop', /\btime\.sleep\s*\(|\basyncio\.sleep\s*\(/, 'attente active en boucle (polling)', 'python'),
  R('py-deepcopy-loop', ['py'], 'medium', 'CPU/Mémoire', 'hot', /\bcopy\.deepcopy\s*\(|\bdeepcopy\s*\(/, 'copie profonde dans une boucle', 'python'),

  // --- C# ---
  R('cs-str-concat-loop', ['cs'], 'high', 'CPU/Mémoire', 'loop', /\w\s*\+=\s*(\$?@?"|\w+\s*\+\s*\$?@?")|\b(\w+)\s*=\s*\2\s*\+/, 'concaténation de string en boucle : une nouvelle chaîne à chaque tour, utiliser StringBuilder', 'csharp-java'),
  R('cs-httpclient-new', ['cs'], 'high', 'Réseau', 'any', /\bnew\s+HttpClient\s*\(/, 'new HttpClient() : épuise les sockets, réutiliser une instance ou IHttpClientFactory', 'csharp-java'),
  R('cs-net-db-loop', ['cs'], 'high', 'Réseau/BD', 'hot', /\.(GetAsync|PostAsync|PutAsync|SendAsync|GetStringAsync|GetFromJsonAsync|ExecuteReader\w*|ExecuteScalar\w*|ExecuteNonQuery\w*|SaveChanges\w*|FindAsync|Find)\s*\(/, 'appel réseau ou base de données dans une boucle (N+1)', 'csharp-java'),
  R('cs-linq-loop', ['cs'], 'medium', 'CPU', 'nested', /\.(Contains|FirstOrDefault|First|Any|Where|Count|SingleOrDefault|IndexOf)\s*\(/, 'recherche LINQ dans une boucle : O(n²), utiliser HashSet/Dictionary', 'csharp-java'),
  R('cs-regex-loop', ['cs'], 'medium', 'CPU', 'hot', /\bnew\s+Regex\s*\(/, 'Regex construite à chaque tour : la sortir en static readonly (RegexOptions.Compiled ou [GeneratedRegex])', 'csharp-java'),
  R('cs-count-any', ['cs'], 'low', 'CPU', 'any', /\.Count\(\)\s*(>|!=)\s*0|\.Count\(\)\s*>=\s*1/, '.Count() > 0 parcourt tout : utiliser .Any()', 'csharp-java'),
  R('cs-tolist-chain', ['cs'], 'low', 'Mémoire', 'any', /\.ToList\(\)\s*\.(Where|Select|Count|First|Any|OrderBy)\b/, 'matérialisation inutile avant une autre requête LINQ', 'csharp-java'),
  R('cs-disposable', ['cs'], 'medium', 'Mémoire/E-S', 'any', /\bnew\s+(SqlConnection|SqlCommand|FileStream|StreamReader|StreamWriter|MemoryStream|Bitmap|HttpResponseMessage|Timer)\s*\(/, 'ressource IDisposable sans using : fuite possible', 'csharp-java', { unless: /\busing\b/ }),
  R('cs-file-loop', ['cs'], 'medium', 'E-S', 'hot', /\bFile\.(ReadAll\w+|WriteAll\w+|Append\w+|Exists|Open\w*)\s*\(/, 'fichier ouvert à chaque tour', 'csharp-java'),

  // --- Java / Kotlin ---
  R('java-str-concat-loop', ['java'], 'high', 'CPU/Mémoire', 'loop', /\w\s*\+=\s*("|\w+\s*\+\s*")|\b(\w+)\s*=\s*\2\s*\+\s*"/, 'concaténation de String en boucle : utiliser StringBuilder', 'csharp-java'),
  R('java-pattern-loop', ['java'], 'medium', 'CPU', 'hot', /\bPattern\.compile\s*\(|\.(matches|replaceAll|replaceFirst|split)\s*\(/, 'regex recompilée à chaque tour (String.matches/replaceAll/split compilent à chaque appel)', 'csharp-java'),
  R('java-net-db-loop', ['java'], 'high', 'Réseau/BD', 'hot', /\.(executeQuery|executeUpdate|prepareStatement|openConnection|send|exchange|getForObject|postForObject)\s*\(|\b(repository|repo|dao)\w*\.(find|get|save)\w*\s*\(/i, 'appel réseau ou base de données dans une boucle (N+1)', 'csharp-java'),
  R('java-lookup-loop', ['java'], 'medium', 'CPU', 'nested', /\.(contains|indexOf)\s*\(/, 'recherche linéaire dans une boucle : O(n²), utiliser HashSet/HashMap', 'csharp-java'),
  R('java-resource', ['java'], 'medium', 'Mémoire/E-S', 'any', /\bnew\s+(FileInputStream|FileOutputStream|FileReader|FileWriter|BufferedReader|BufferedWriter|Scanner)\s*\(/, 'flux ouvert sans try-with-resources : fuite possible', 'csharp-java', { unless: /\btry\s*\(/ }),

  // --- PHP ---
  R('php-db-loop', ['php'], 'high', 'BD', 'hot', /->(query|prepare|execute)\s*\(|\bmysqli_query\s*\(|::(find|findOrFail|where|first)\s*\(/, 'requête base de données dans une boucle (N+1)', 'php'),
  R('php-io-loop', ['php'], 'high', 'Réseau/E-S', 'hot', /\b(file_get_contents|fopen|file_put_contents|curl_exec|file)\s*\(/, 'E/S ou appel HTTP dans une boucle', 'php'),
  R('php-in-array-loop', ['php'], 'medium', 'CPU', 'nested', /\b(in_array|array_search|array_key_exists)\s*\(/, 'recherche linéaire dans une boucle : O(n²), indexer avec array_flip / isset', 'php'),
  R('php-count-in-for', ['php'], 'low', 'CPU', 'any', /\bfor\s*\([^;]*;[^;]*\bcount\s*\(/, 'count() réévalué à chaque tour de for', 'php'),
  R('php-str-concat-loop', ['php'], 'low', 'CPU/Mémoire', 'loop', /\.=/, 'concaténation en boucle : implode() sur un tableau si le volume est grand', 'php'),

  // --- tous langages ---
  R('sql-select-star', ['js', 'py', 'cs', 'java', 'php'], 'low', 'E-S/Réseau', 'any', /\bSELECT\s+\*\s+FROM\b/i, 'SELECT * : rapatrie des colonnes inutiles', 'js-ts', { raw: true }),
];

// Règles calculées sur le fichier entier (fuites, effets sans dépendances…).
const FILE_RULES = [
  { id: 'js-listener-leak', langs: ['js'], sev: 'medium', res: 'Mémoire', ref: 'js-ts', open: /\baddEventListener\s*\(/, close: /\bremoveEventListener\s*\(|\bsignal\s*:|\bonce\s*:\s*true/, msg: 'addEventListener sans removeEventListener dans le fichier : fuite d\'écouteurs' },
  { id: 'js-interval-leak', langs: ['js'], sev: 'medium', res: 'CPU/Mémoire', ref: 'js-ts', open: /\bsetInterval\s*\(/, close: /\bclearInterval\s*\(/, msg: 'setInterval sans clearInterval : la minuterie survit au composant' },
  { id: 'js-observer-leak', langs: ['js'], sev: 'medium', res: 'Mémoire', ref: 'js-ts', open: /\bnew\s+(IntersectionObserver|ResizeObserver|MutationObserver|PerformanceObserver)\s*\(/, close: /\.disconnect\s*\(|\.unobserve\s*\(/, msg: 'observer jamais déconnecté' },
  { id: 'r3f-dispose', langs: ['js'], sev: 'low', res: 'Mémoire/GPU', ref: 'react-three', open: /\bnew\s+(THREE\.)?(WebGLRenderer|WebGLRenderTarget|\w+Geometry|\w+Material)\s*\(/, close: /\.dispose\s*\(|useMemo|useLoader|<Canvas/, msg: 'ressources GPU créées à la main sans dispose() visible' },
  { id: 'r3f-frameloop', langs: ['js'], sev: 'low', res: 'CPU/GPU', ref: 'react-three', open: /<Canvas\b/, close: /\bframeloop\s*=/, msg: '<Canvas> sans frameloop : rendu continu à 60 i/s même quand rien ne bouge' },
];

// ---------- nettoyage du code ----------
// Vide le contenu des chaînes (garde les guillemets) et ôte les commentaires, ligne par ligne,
// en suivant les commentaires de bloc et les template literals sur plusieurs lignes.
function cleanLines(text, lang) {
  const lines = text.split(/\r?\n/);
  const out = [];
  let inBlock = false; let inStr = null; // inStr : ' " ` ''' """
  const hashComment = lang === 'py' || lang === 'php';
  const slashComment = lang !== 'py';
  for (const line of lines) {
    let s = '';
    for (let i = 0; i < line.length; i++) {
      const c = line[i]; const n = line[i + 1];
      if (inBlock) { if (c === '*' && n === '/') { inBlock = false; i++; } continue; }
      if (inStr) {
        if (c === '\\') { i++; continue; }
        if (inStr.length === 3 ? line.startsWith(inStr, i) : c === inStr) { s += inStr; i += inStr.length - 1; inStr = null; }
        else s += ' ';
        continue;
      }
      if (slashComment && c === '/' && n === '*') { inBlock = true; i++; continue; }
      if (slashComment && c === '/' && n === '/') break;
      if (hashComment && c === '#') break;
      if (lang === 'py' && (line.startsWith('"""', i) || line.startsWith("'''", i))) { inStr = line.slice(i, i + 3); s += inStr; i += 2; continue; }
      if (c === '"' || c === "'" || (c === '`' && lang === 'js')) { inStr = c; s += c; continue; }
      s += c;
    }
    // une chaîne simple non fermée ne déborde pas sur la ligne suivante (sauf ` et """)
    if (inStr === '"' || inStr === "'") inStr = null;
    out.push(s);
  }
  return { raw: lines, code: out };
}

// ---------- contextes chauds ----------
const HEAD_LOOP = /\b(for|while|foreach)\s*\(|\bdo\s*\{|\bfor\s+await\s*\(/;
const HEAD_ITER = /\.(forEach|map|flatMap|filter|reduce|reduceRight|some|every|find|findIndex|Select|Where|ForEach)\s*\(|\barray_map\s*\(|\barray_filter\s*\(/;
const HEAD_FRAME = /\buseFrame\s*\(|\brequestAnimationFrame\s*\(|\bsetAnimationLoop\s*\(|\bonBeforeRender\b|\bgsap\.ticker\.add\s*\(|\bticker\.add\s*\(/;

// Callback d'itération : seulement l'intérieur de ses parenthèses (« a.filter(…).sort() » n'est pas un tri dans une boucle).
function iterBody(line, idx, kind) {
  const open = line.indexOf('(', idx);
  if (open === -1) return '';
  if (kind !== 'iter') return line.slice(open + 1);
  let d = 0;
  for (let i = open; i < line.length; i++) {
    if (line[i] === '(') d++;
    else if (line[i] === ')' && --d === 0) return line.slice(open + 1, i);
  }
  return line.slice(open + 1);
}

// Remonte jusqu'à la déclaration englobante la plus proche : vrai seulement pour le corps d'un composant
// (nom en majuscule). Faux dans un useMemo, useState(() => …), useRef, ou une fonction utilitaire (nom en minuscule).
const DECL = /\b(useMemo\s*\(|useCallback\s*\(|useRef\s*\(|useState\s*\(\s*\(\)\s*=>)|\bfunction\s+(\w+)|\b(?:const|let)\s+(\w+)\s*=\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*(?::[^=]+)?=>/;
function inComponentBody(code, i) {
  for (let k = i, n = 0; k >= 0 && n < 80; k--, n++) {
    const m = DECL.exec(code[k]);
    if (!m) continue;
    // déclaration ouverte et refermée sur la même ligne : elle n'englobe pas la ligne i
    let d = 0;
    for (const ch of code[k].slice(m.index)) d += ch === '(' || ch === '{' ? 1 : ch === ')' || ch === '}' ? -1 : 0;
    if (k < i && d <= 0) continue;
    if (m[1]) return false;
    return /^[A-Z]/.test(m[2] || m[3]);
  }
  return false;
}

function contextsBrace(code) {
  // Pour chaque ligne : { stack: Set de types actifs, head: type ouvert sur cette ligne, tail: texte après l'en-tête }
  const res = [];
  const stack = []; // { kind, depth }
  let depth = 0;
  let pending = null; // { kind, ttl }
  for (const line of code) {
    const active = new Set(stack.map((e) => e.kind));
    let head = null; let headIdx = -1; let headLen = 0;
    for (const [kind, re] of [['frame', HEAD_FRAME], ['loop', HEAD_LOOP], ['iter', HEAD_ITER]]) {
      const m = re.exec(line);
      if (m && (headIdx === -1 || m.index < headIdx)) { head = kind; headIdx = m.index; headLen = m[0].length; }
    }
    const inherited = pending && pending.ttl > 0 && !head ? pending.kind : null;
    // body : ce qui suit l'en-tête sur la même ligne (ex. « b.includes(x) » dans « a.filter((x) => b.includes(x)) »)
    res.push({ active, head, tail: head ? line.slice(headIdx) : '', body: head ? iterBody(line, headIdx, head) : '', inherited });
    if (head) pending = { kind: head, ttl: 2, opened: false };
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '{') {
        depth++;
        if (pending && !pending.opened && (!head || i > headIdx)) { stack.push({ kind: pending.kind, depth }); pending.opened = true; }
      } else if (c === '}') {
        while (stack.length && stack[stack.length - 1].depth >= depth) stack.pop();
        depth = Math.max(0, depth - 1);
      }
    }
    if (pending) {
      if (pending.opened) pending = null;
      else if (/(\)|=>|\bdo|\belse)\s*$/.test(line.trim()) || line.trim() === '') pending.ttl--;
      else if (!head) pending = null;
      else pending.ttl--;
      if (pending && pending.ttl <= 0) pending = null;
    }
  }
  return res;
}

function contextsPython(code) {
  const res = [];
  const stack = []; // { indent, kind }
  for (const line of code) {
    const trimmed = line.trim();
    const indent = line.length - line.trimStart().length;
    if (trimmed) while (stack.length && indent <= stack[stack.length - 1].indent) stack.pop();
    const active = new Set(stack.map((e) => e.kind));
    let head = null; let tail = '';
    if (/^(async\s+)?(for|while)\b.*:\s*$/.test(trimmed)) { head = 'loop'; tail = trimmed; stack.push({ indent, kind: 'loop' }); }
    else if (/[[({].*\bfor\b.+\bin\b.*[\])}]/.test(trimmed)) { head = 'iter'; tail = trimmed; }
    res.push({ active, head, tail, inherited: null });
  }
  return res;
}

function ctxMatch(rule, c) {
  const hot = (s) => s.has('loop') || s.has('iter') || s.has('frame');
  switch (rule.ctx) {
    case 'any': return 'line';
    case 'hot': return hot(c.active) || (c.inherited && c.inherited !== null) ? 'line' : c.head ? 'tail' : null;
    case 'nested': return hot(c.active) ? 'line' : c.head ? 'body' : null;
    case 'loop': return c.active.has('loop') || c.inherited === 'loop' ? 'line' : c.head === 'loop' ? 'tail' : null;
    case 'frame': return c.active.has('frame') || c.inherited === 'frame' ? 'line' : c.head === 'frame' ? 'tail' : null;
    default: return null;
  }
}

// ---------- analyse ----------
const findings = [];
const refs = new Set();
let scanned = 0;
const LANG_NAME = { js: 'JS/TS', py: 'Python', cs: 'C#', java: 'Java', php: 'PHP' };
const langCount = {};

for (const f of files) {
  const ext = extname(f.path).toLowerCase();
  const rel = relative(process.cwd(), f.path).replaceAll('\\', '/') || f.path;

  if (ASSET_EXT.has(ext)) {
    const kb = f.size / 1024;
    let msg = null; let sev = 'medium';
    if (['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.tif', '.tiff'].includes(ext) && kb > 150) msg = `image ${ext} de ${Math.round(kb)} Ko : convertir en WebP/AVIF et redimensionner`;
    else if (['.webp', '.avif'].includes(ext) && kb > 400) msg = `image de ${Math.round(kb)} Ko : redimensionner`;
    else if (['.glb', '.gltf'].includes(ext) && kb > 2048) msg = `modèle 3D de ${(kb / 1024).toFixed(1)} Mo : gltf-transform optimize (Meshopt + WebP)`;
    else if (['.hdr', '.exr'].includes(ext) && kb > 1024) msg = `environnement HDR de ${(kb / 1024).toFixed(1)} Mo : réduire ou remplacer par des Lightformer`;
    else if (['.mp4', '.mov', '.webm'].includes(ext) && kb > 5120) msg = `vidéo de ${(kb / 1024).toFixed(1)} Mo : réencoder, charger à la demande`;
    else if (['.wav'].includes(ext) && kb > 500) { msg = `son WAV de ${Math.round(kb)} Ko : Opus/MP3`; sev = 'low'; }
    else if (['.ttf', '.otf', '.woff'].includes(ext)) { msg = 'police non woff2 : convertir et sous-ensembler'; sev = 'low'; }
    if (msg) { findings.push({ sev, id: 'asset-weight', res: 'Front/Réseau', file: rel, line: 0, msg, snippet: '' }); refs.add('front-assets'); }
    continue;
  }

  const lang = LANG_BY_EXT[ext];
  if (!lang || f.size > MAX_FILE_BYTES || /\.min\.(js|css)$/.test(f.path) || /\.d\.ts$/.test(f.path)) continue;
  let text;
  try { text = readFileSync(f.path, 'utf8'); } catch { continue; }
  const { raw, code } = cleanLines(text, lang);
  if (raw.length > 5 && text.length / raw.length > 400) continue; // fichier minifié ou généré
  scanned++;
  langCount[lang] = (langCount[lang] || 0) + 1;
  const ctxs = lang === 'py' ? contextsPython(code) : contextsBrace(code);

  for (let i = 0; i < code.length; i++) {
    const c = ctxs[i];
    for (const rule of RULES) {
      if (!rule.langs.includes(lang)) continue;
      const where = ctxMatch(rule, c);
      if (!where) continue;
      const src = rule.raw ? raw[i] : code[i];
      const text2 = rule.raw ? src : where === 'tail' ? c.tail : where === 'body' ? c.body : src;
      if (!rule.re.test(text2)) continue;
      if (rule.skipHeader && rule.skipHeader.test(code[i])) continue;
      if (rule.unless && rule.unless.test(raw[i])) continue;
      if (rule.unlessCode && rule.unlessCode.test(code[i])) continue;
      if (rule.needsIndent && !/^\s+/.test(raw[i])) continue;
      if (rule.skipIf && rule.skipIf(code, i)) continue;
      if (rule.inComponent && !inComponentBody(code, i)) continue;
      if (!code[i].trim()) continue;
      findings.push({ sev: rule.sev, id: rule.id, res: rule.res, file: rel, line: i + 1, msg: rule.msg, snippet: raw[i].trim().slice(0, 90) });
      refs.add(rule.ref);
    }
  }

  // règles « fichier entier »
  const whole = code.join('\n');
  for (const fr of FILE_RULES) {
    if (!fr.langs.includes(lang)) continue;
    if (fr.id === 'r3f-dispose' && /<Canvas|useMemo|useLoader/.test(raw.join('\n'))) continue;
    const m = fr.open.exec(whole);
    if (m && !fr.close.test(whole)) {
      const line = whole.slice(0, m.index).split('\n').length;
      findings.push({ sev: fr.sev, id: fr.id, res: fr.res, file: rel, line, msg: fr.msg, snippet: raw[line - 1].trim().slice(0, 90) });
      refs.add(fr.ref);
    }
  }

  // useEffect sans tableau de dépendances : s'exécute après chaque rendu
  if (lang === 'js') {
    const re = /\buse(Layout)?Effect\s*\(/g; let m;
    while ((m = re.exec(whole))) {
      let d = 0; let topComma = false; let j = m.index + m[0].length - 1;
      for (; j < whole.length; j++) {
        const ch = whole[j];
        if (ch === '(' || ch === '{' || ch === '[') d++;
        else if (ch === ')' || ch === '}' || ch === ']') { d--; if (d === 0) break; }
        else if (ch === ',' && d === 1) topComma = true;
      }
      if (!topComma) {
        const line = whole.slice(0, m.index).split('\n').length;
        findings.push({ sev: 'medium', id: 'react-effect-no-deps', res: 'CPU', file: rel, line, msg: 'useEffect sans tableau de dépendances : relancé après chaque rendu', snippet: raw[line - 1].trim().slice(0, 90) });
        refs.add('react-three');
      }
    }
  }
}

// ---------- sortie ----------
const kept = findings
  .filter((f) => SEV_RANK[f.sev] >= SEV_RANK[opt.min])
  .sort((a, b) => SEV_RANK[b.sev] - SEV_RANK[a.sev] || a.id.localeCompare(b.id) || a.file.localeCompare(b.file) || a.line - b.line);

const ms = performance.now() - t0;
const bySev = { high: 0, medium: 0, low: 0 };
for (const f of kept) bySev[f.sev]++;
const refFiles = [...refs].sort().map((r) => `references/${r}.md`);

if (opt.json) {
  console.log(JSON.stringify({ scannedFiles: scanned, ms: Math.round(ms), counts: bySev, references: refFiles, findings: kept }, null, 1));
  process.exit(0);
}

const langs = Object.entries(langCount).map(([l, n]) => `${LANG_NAME[l]} ${n}`).join(', ') || 'aucun';
console.log(`GreenSkill scan : ${scanned} fichiers de code (${langs}) en ${Math.round(ms)} ms.`);
console.log(`${kept.length} signalements : ${bySev.high} high, ${bySev.medium} medium, ${bySev.low} low.`);
if (kept.length) console.log(`Références à charger : ${refFiles.join(', ')}`);
const perRule = {};
let hidden = 0;
for (const f of kept) {
  perRule[f.id] = (perRule[f.id] || 0) + 1;
  if (perRule[f.id] > opt.max) { hidden++; continue; }
  const loc = f.line ? `${f.file}:${f.line}` : f.file;
  console.log(`${f.sev.toUpperCase().padEnd(6)} ${f.id.padEnd(22)} ${loc}  ${f.snippet ? '| ' + f.snippet : ''}`);
}
if (hidden) console.log(`… ${hidden} autres masqués (plus de ${opt.max} par règle, voir --max ou --json).`);
if (kept.length) {
  console.log('\nRègles :');
  const seen = new Set();
  for (const f of kept) if (!seen.has(f.id)) { seen.add(f.id); console.log(`  ${f.id} (${f.res}) : ${f.msg}`); }
}
