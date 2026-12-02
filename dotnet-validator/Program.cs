using System.Text.Json;

namespace SchatetsuValidator;

class Program
{
    static int Main(string[] args)
    {
        var rootDir = args.Length > 0 ? args[0] : Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", ".."));
        var dataDir = Path.Combine(rootDir, "data");
        if (!Directory.Exists(dataDir))
        {
            dataDir = Path.GetFullPath(Path.Combine(Directory.GetCurrentDirectory(), "..", "data"));
        }

        var requiredFiles = new[]
        {
            "hiragana.json",
            "katakana.json",
            "vocabulary.json",
            "kanji.json",
            "grammar.json",
            "characters.json",
            "textbooks.json",
            "jlpt_levels.json",
            "campaign_levels.json"
        };

        Console.WriteLine("=== C# .NET 8 CURRICULUM & ENGINE VALIDATOR ===");
        int totalEntries = 0;

        foreach (var file in requiredFiles)
        {
            var path = Path.Combine(dataDir, file);
            if (!File.Exists(path))
            {
                Console.Error.WriteLine($"[FAIL] Missing data file: {path}");
                return 1;
            }

            using var doc = JsonDocument.Parse(File.ReadAllText(path));
            if (doc.RootElement.ValueKind != JsonValueKind.Array)
            {
                Console.Error.WriteLine($"[FAIL] {file} root must be JSON array");
                return 1;
            }

            int count = doc.RootElement.GetArrayLength();
            totalEntries += count;
            Console.WriteLine($"[OK]   {file,-22} {count,4} entries");
        }

        // Verify 40 fighters & 60 campaign levels specifically
        var charsDoc = JsonDocument.Parse(File.ReadAllText(Path.Combine(dataDir, "characters.json")));
        if (charsDoc.RootElement.GetArrayLength() < 40)
        {
            Console.Error.WriteLine("[FAIL] Expected at least 40 characters.");
            return 1;
        }

        var campDoc = JsonDocument.Parse(File.ReadAllText(Path.Combine(dataDir, "campaign_levels.json")));
        int campCount = campDoc.RootElement.GetArrayLength();
        if (campCount < 60)
        {
            Console.Error.WriteLine($"[FAIL] Expected >= 60 campaign levels, found {campCount}.");
            return 1;
        }

        Console.WriteLine($"=== ALL {requiredFiles.Length} DATABASES VALIDATED ({totalEntries} TOTAL ITEMS) ===");
        return 0;
    }
}
