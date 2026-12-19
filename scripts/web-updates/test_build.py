import io
import unittest
from zipfile import ZipFile

from build import make_patch, verify_base


FORMAL = b"window.RP_LOCAL_VERSION = '2.9.256'; window.RP_LOCAL_RELEASE = 600; setReviewCapture(false)"


class WebPatchBuildTests(unittest.TestCase):
    def setUp(self):
        self.base = {'index.html': FORMAL, 'assets/css/base.css': b'base', 'assets/js/app.js': b'base js'}

    def test_second_revision_contains_all_changes_relative_to_apk(self):
        first = self.base | {'assets/css/base.css': b'first'}
        second = first | {'assets/js/app.js': b'second'}
        archive, paths = make_patch(self.base, second, ['web/assets/css/base.css', 'web/assets/js/app.js'])
        self.assertEqual(paths, ['assets/css/base.css', 'assets/js/app.js'])
        with ZipFile(io.BytesIO(archive)) as patch:
            self.assertEqual(self.base | {p: patch.read(p) for p in patch.namelist()}, second)

    def test_private_or_mismatching_base_is_rejected(self):
        self.assertEqual(verify_base(self.base, self.base), ('2.9.256', 600))
        private = self.base | {'review.html': b'private'}
        with self.assertRaisesRegex(ValueError, 'formal edition'):
            verify_base(private, private)
        with self.assertRaisesRegex(ValueError, 'does not match'):
            verify_base(self.base, self.base | {'assets/css/base.css': b'modified'})

    def test_unsupported_release_changes_require_an_apk(self):
        valid_delta = self.base | {'assets/css/base.css': b'new'}
        for delta, paths, reason in (
            (valid_delta, ['native/com/rphub/app/BackupOutput.java'], 'Android shell'),
            (valid_delta | {'assets/native/download-hook.js': b'new'}, [], 'full APK'),
            (valid_delta | {'assets/js/../review.html': b'new'}, [], 'full APK'),
            (valid_delta | {'assets/css/Base.css': b'new'}, [], 'full APK'),
            ({'index.html': FORMAL, 'assets/js/app.js': b'base js'}, [], 'Removed assets'),
            (valid_delta | {'index.html': FORMAL.replace(b'600', b'602')}, [], 'cannot change APK version'),
        ):
            with self.subTest(reason=reason, paths=paths), self.assertRaisesRegex(ValueError, reason):
                make_patch(self.base, delta, paths)


if __name__ == '__main__':
    unittest.main()
