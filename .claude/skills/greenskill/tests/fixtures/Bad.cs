// Fichier de test : « expect: <règle> » = ce que scan.mjs doit trouver.
using System.Collections.Generic;
using System.Linq;
using System.Net.Http;
using System.Text.RegularExpressions;

public class Report
{
    public string Build(List<string> lines, List<string> banned)
    {
        string result = "";
        foreach (var line in lines)
        {
            result += line + ";"; // expect: cs-str-concat-loop
            if (banned.Contains(line)) continue; // expect: cs-linq-loop
            var re = new Regex("^#"); // expect: cs-regex-loop
        }
        return result;
    }

    public async System.Threading.Tasks.Task<int> Count(List<string> urls)
    {
        var client = new HttpClient(); // expect: cs-httpclient-new
        int n = 0;
        foreach (var u in urls)
        {
            var r = await client.GetAsync(u); // expect: cs-net-db-loop
            n++;
        }
        return urls.Count() > 0 ? n : 0; // expect: cs-count-any
    }
}
