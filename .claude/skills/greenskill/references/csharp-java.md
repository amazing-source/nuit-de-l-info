# C# / .NET et Java / Kotlin

## cs-str-concat-loop / java-str-concat-loop

`string` est immuable : `s += x` dans une boucle recopie toute la chaîne à chaque tour, O(n²) en temps et en mémoire. C'est l'exemple cité par le défi.

Règle équivalente chez Creedengo (ex-ecoCode, Green Code Initiative) pour C# : **GCI75**, « Don't concatenate strings in loops ». Elle précise quand l'ignorer : cinq concaténations ou moins, le surcoût est nul ou marginal. Même seuil ici : ne pas corriger une boucle dont on sait qu'elle fait quelques tours.

```csharp
// avant
string result = "";
foreach (var line in lines) result += line + ";";
// après
var sb = new StringBuilder();
foreach (var line in lines) sb.Append(line).Append(';');
string result = sb.ToString();
// ou, si c'est une simple jointure (attention au ';' final : string.Join n'en met pas)
string result = string.Join(";", lines) + (lines.Count > 0 ? ";" : "");
```

Java : `StringBuilder` de la même façon, ou `String.join` / `Collectors.joining`. Piège : vérifier le séparateur final et le cas de la liste vide. Le compilateur Java optimise `a + b + c` sur **une** ligne, pas à travers les tours de boucle.

## cs-httpclient-new

`new HttpClient()` à chaque appel : chaque instance ouvre ses sockets, qui restent en TIME_WAIT après `Dispose` (épuisement des ports sous charge). Correctif : une instance `static readonly` partagée (avec `SocketsHttpHandler { PooledConnectionLifetime = TimeSpan.FromMinutes(2) }` pour suivre les changements DNS), ou `IHttpClientFactory` en ASP.NET Core. Piège : les en-têtes par défaut (`DefaultRequestHeaders`) deviennent partagés ; passer les en-têtes par requête (`HttpRequestMessage`).

## cs-net-db-loop / java-net-db-loop

Règle équivalente chez Creedengo pour C# : **GCI72**, « Don't execute SQL queries in loops » (une seule requête groupée à la place). Creedengo n'a pas de règle C# pour l'appel d'un service web dans une boucle, l'autre exemple du défi : ce skill le couvre avec la même règle.

N+1 : une requête par élément. Correctifs : EF Core `Include` / `Where(x => ids.Contains(x.Id))` en une requête, `SaveChanges` **une fois** après la boucle ; JDBC `addBatch()`/`executeBatch()` ; JPA `JOIN FETCH` ou `@EntityGraph`, `findAllById(ids)`. Appels HTTP : endpoint groupé, sinon `Task.WhenAll` / `CompletableFuture.allOf` borné. Pièges : `SaveChanges` unique = une seule transaction (une erreur annule tout) ; ordre des résultats.

## cs-linq-loop / java-lookup-loop

`list.Contains`, `FirstOrDefault`, `Any`, `Where` dans une boucle sur une `List` : O(n²). Correctif : `HashSet<T>` / `Dictionary<K,V>` (C#), `HashSet` / `HashMap` (Java) construit une fois. Pièges : comparateur d'égalité (chaînes sensibles à la casse ? passer `StringComparer.OrdinalIgnoreCase` si l'ancien code l'était), `ToDictionary` lève une exception sur clé en double (utiliser `GroupBy` ou `TryAdd`), `FirstOrDefault` garde le premier.

## cs-regex-loop / java-pattern-loop

Regex construite à chaque tour. C# : champ `static readonly Regex` avec `RegexOptions.Compiled`, ou `[GeneratedRegex]` (.NET 7+). Les méthodes statiques `Regex.IsMatch` utilisent un petit cache, gain plus faible. Java : `private static final Pattern P = Pattern.compile(...)` ; `String.matches`, `replaceAll`, `split` (motif de plus d'un caractère) recompilent à chaque appel.

## cs-count-any

`.Count() > 0` sur un `IEnumerable` parcourt tout ; `.Any()` s'arrête au premier. Sur une `List`, utiliser la propriété `.Count`. Sur une requête EF, `Any()` donne un `EXISTS` SQL.

## cs-tolist-chain

`.ToList().Where(...)` : matérialise tout en mémoire (et, avec EF, rapatrie toute la table) avant de filtrer. Filtrer d'abord, `ToList()` à la fin. Piège EF : certaines expressions ne se traduisent pas en SQL ; vérifier que la requête s'exécute.

## cs-disposable / java-resource

Ressource ouverte sans `using` (C#) ou try-with-resources (Java) : fichier, connexion ou socket qui reste ouvert jusqu'au ramasse-miettes, voire au-delà. Correctif : `using var x = new ...;` / `try (var x = new ...) { }`. Piège : ne pas fermer une ressource renvoyée à l'appelant.

## cs-file-loop

`File.ReadAllText` / `File.Exists` dans une boucle : un accès disque par tour. Lire une fois, mettre en cache ; écriture : un `StreamWriter` ouvert une fois.

## Mesurer

C# : BenchmarkDotNet (`[MemoryDiagnoser]` donne les allocations). Java : JMH. Voir `mesure.md`.
