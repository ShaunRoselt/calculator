"""Check staging limits and error handling without a Steam account."""
from unittest import TestCase
from unittest.mock import patch

from mods.portal2 import steam_cloud as cloud


class ChamberUploadTests(TestCase):
    def test_size_limits(self):
        self.assertEqual(cloud.MAX_WRITE_BYTES, 104857600)
        self.assertEqual(cloud.MAX_FILE_BYTES, 209715200)
        for size in (1, cloud.MAX_WRITE_BYTES, cloud.MAX_WRITE_BYTES + 1, cloud.MAX_FILE_BYTES):
            cloud.check_size(size)
        for size in (0, cloud.MAX_FILE_BYTES + 1):
            with self.assertRaises(ValueError):
                cloud.check_size(size)

    def setUp(self):
        self.calls = []
        self.fail_at = None

    def storage(self, method, *args, **kwargs):
        self.calls.append(method)
        if method == 'FileWriteStreamOpen':
            return cloud.INVALID_STREAM if method == self.fail_at else 2**40
        if method != 'FileWrite':
            self.assertEqual(args[0].value, 2**40)
        if method in ('FileWrite', 'FileWriteStreamWriteChunk'):
            self.assertEqual(len(args[1]), args[2])
            self.received.extend(args[1])
        return method != self.fail_at

    @patch.object(cloud, 'MAX_WRITE_BYTES', 4)
    def test_single_and_streamed_writes(self):
        for data in (b'VBSP', b'VBSP\0', b'VBSP\0abc'):
            self.received = bytearray()
            self.calls.clear()
            cloud.write_chamber(self.storage, b'mymaps/example.bsp', data)
            self.assertEqual(self.received, data)
            self.assertEqual(self.calls, ['FileWrite'] if len(data) == 4 else [
                'FileWriteStreamOpen', 'FileWriteStreamWriteChunk', 'FileWriteStreamWriteChunk',
                'FileWriteStreamClose'])

    @patch.object(cloud, 'MAX_WRITE_BYTES', 4)
    def test_failed_write_never_publishes(self):
        for method in ('FileWrite', 'FileWriteStreamOpen', 'FileWriteStreamWriteChunk', 'FileWriteStreamClose'):
            self.received = bytearray()
            self.calls.clear()
            self.fail_at = method
            with self.assertRaises(OSError):
                cloud.write_chamber(self.storage, b'mymaps/example.bsp', b'VBSP' if method == 'FileWrite' else b'VBSPx')
            if method in ('FileWrite', 'FileWriteStreamOpen'):
                self.assertEqual(self.calls, [method])
            else:
                self.assertEqual(self.calls[-1], 'FileWriteStreamCancel')
