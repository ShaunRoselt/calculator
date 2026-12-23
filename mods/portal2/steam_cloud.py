"""Stage one Portal 2 BSP through the Steam Remote Storage API."""
from ctypes import c_uint64

# https://partner.steamgames.com/doc/api/ISteamRemoteStorage#k_unMaxCloudFileChunkSize
MAX_WRITE_BYTES = 100 * 1024 * 1024
MAX_FILE_BYTES = 200 * 1024 * 1024
INVALID_STREAM = (1 << 64) - 1


def check_size(size):
    if not 0 < size <= MAX_FILE_BYTES:
        raise ValueError(f'Cannot stage a {size:,}-byte chamber in Steam Cloud (1 byte to 200 MiB)')


def write_chamber(storage, name, data):
    """Use the caller's ISteamRemoteStorage adapter. Do not publish the item."""
    check_size(len(data))
    if len(data) <= MAX_WRITE_BYTES:
        if not storage('FileWrite', name, data, len(data)):
            raise OSError('Steam Cloud could not write the chamber')
        return

    stream = c_uint64(storage('FileWriteStreamOpen', name, ret=c_uint64))
    if stream.value == INVALID_STREAM:
        raise OSError('Steam Cloud could not open a chamber stream')
    try:
        for offset in range(0, len(data), MAX_WRITE_BYTES):
            chunk = data[offset:offset + MAX_WRITE_BYTES]
            if not storage('FileWriteStreamWriteChunk', stream, chunk, len(chunk)):
                raise OSError(f'Steam Cloud failed at chamber byte {offset:,}')
        if not storage('FileWriteStreamClose', stream):
            raise OSError('Steam Cloud could not commit the chamber')
    except BaseException:
        # Until Close succeeds, cancelling preserves the previous map.
        storage('FileWriteStreamCancel', stream)
        raise
