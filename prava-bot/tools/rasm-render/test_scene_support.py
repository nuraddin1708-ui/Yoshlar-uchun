import json
from pathlib import Path
import unittest
from batch_blender import supported


class SceneSupportTests(unittest.TestCase):
    def test_existing_supported_examples(self):
        bank = json.loads((Path(__file__).resolve().parents[2] / 'questions.json').read_text())
        examples = {str(q['id']): q for q in bank}
        for qid in ('R-003','R-008','R-010','R-053','R-023','R-024','R-043','R-045','R-055'):
            self.assertTrue(supported(examples[qid]), qid)

    def test_rejects_unimplemented_controls_and_signs(self):
        car = {'c': 'red', 'from': 'S'}
        for extra in ({'ctrl': {'face':'S'}}, {'signs': {'S':'3.19'}}, {'tee':'N'}):
            self.assertFalse(supported({'pic':{'t':'x','cars':[car], **extra}}))
        self.assertFalse(supported({'pic':{'t':'road','obstacle':'S','cars':[car]}}))

    def test_rejects_unimplemented_tram_approaches(self):
        for tram in ({'kind':'tram','from':'S'}, {'kind':'tram','from':'W','go':'left'}):
            self.assertFalse(supported({'pic':{'t':'x','tram':True,'cars':[tram]}}))


if __name__ == '__main__':
    unittest.main()
