import unittest
from urllib.error import HTTPError

from tara import rebuild_abstract, search, strip_jats


class TaraTests(unittest.TestCase):
    def test_reverse_index_with_sparse_positions(self):
        self.assertEqual(rebuild_abstract({"iki": [4, 2000], "Bir": [0, "1", -1, True]}), "Bir iki")
        self.assertEqual(rebuild_abstract([]), "")
        self.assertEqual(len(rebuild_abstract({"söz": list(range(2300))}).split()), 2000)

    def test_strip_jats(self):
        data = '<jats:p>A &amp; B <jats:i>önemli</jats:i>.</jats:p><jats:p a="a>b">&#304; &lt; 2</jats:p>'
        self.assertEqual(strip_jats(data), "A & B önemli. İ < 2")
        self.assertEqual(strip_jats("a < 2"), "a < 2")
        self.assertEqual(strip_jats({}), "")

    def test_fallback_without_network(self):
        calls = []

        def fetch(url, params):
            calls.append((url, params))
            if len(calls) == 1:
                raise HTTPError(url, 429, "limit", None, None)
            return {"message": {"items": [{"title": ["Örnek başlık"], "abstract": "<jats:p>Bir özet.</jats:p>",
                                          "issued": {"date-parts": [[2024]]}, "language": "tr", "DOI": "10.1234/a"},
                                         {"title": ["English"], "abstract": "English", "language": "en"}]}}

        result = search("öğrenme", 20, ["2020", "2026"], "tr", "test-key", fetch)
        self.assertEqual([item["year"] for item in result["sources"]], [2024])
        self.assertEqual(result["sources"][0]["abstract"], "Bir özet.")
        self.assertEqual(calls[0][1]["api_key"], "test-key")
        self.assertNotIn("api_key", calls[1][1])
        self.assertIn("until-pub-date:2026", calls[1][1]["filter"])

    def test_openalex_response(self):
        def fetch(_url, _params):
            return {"results": [None, {"title": ["Invalid"]}, {"title": "Başlık", "publication_year": 2024,
                                "abstract_inverted_index": {"son": [4], "İlk": [0]}, "cited_by_count": True}]}

        result = search("öğrenme", 20, None, "", fetch=fetch)
        self.assertEqual([item["abstract"] for item in result["sources"]], ["İlk son"])
        self.assertIsNone(result["sources"][0]["cited"])
