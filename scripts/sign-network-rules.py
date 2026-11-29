#!/usr/bin/env python3
"""Produce the Minisign envelope consumed by BJUT-AL from an offline Ed25519 key."""

import argparse
import base64
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--key", type=Path, required=True, help="Private PEM outside the checkout")
    args = parser.parse_args()
    repo = Path(__file__).resolve().parent.parent
    key = args.key.resolve(strict=True)
    if key.is_relative_to(repo) or key.stat().st_mode & 0o077:
        parser.error("Keep the private key outside the checkout with permissions 0600.")

    public_der = subprocess.check_output(["openssl", "pkey", "-in", str(key), "-pubout", "-outform", "DER"])
    ed25519_prefix = bytes.fromhex("302a300506032b6570032100")
    if not public_der.startswith(ed25519_prefix) or len(public_der) != len(ed25519_prefix) + 32:
        parser.error("The rule signing key must be Ed25519.")
    raw_public = public_der[len(ed25519_prefix):]
    key_id = hashlib.sha256(raw_public).digest()[:8]

    def b64(value):
        return base64.b64encode(value).decode("ascii")

    rules = repo / "rules"
    pinned = rules / "v1.pub"
    public_key = "untrusted comment: BJUT-AL network rules signing key\n" + b64(b"Ed" + key_id + raw_public) + "\n"
    if pinned.exists() and pinned.read_text() != public_key:
        parser.error("This key does not match the pinned public key.")

    payload = (rules / "v1.json").read_bytes()
    json.loads(payload)
    comment = b"BJUT-AL network rules v1"
    with tempfile.TemporaryDirectory(prefix="bjut-rules-") as temp:
        message = Path(temp) / "message"

        def sign(value):
            message.write_bytes(value)
            return subprocess.check_output(["openssl", "pkeyutl", "-sign", "-rawin", "-inkey", str(key), "-in", str(message)])

        signature = sign(hashlib.blake2b(payload).digest())
        global_signature = sign(signature + comment)

    envelope = {
        "payload": b64(payload),
        "signature": "\n".join((
            "untrusted comment: BJUT-AL network rules",
            b64(b"ED" + key_id + signature),
            "trusted comment: " + comment.decode("ascii"),
            b64(global_signature),
        )),
    }
    pinned.write_text(public_key)
    (rules / "v1.bundle.json").write_text(json.dumps(envelope, indent=2) + "\n")


if __name__ == "__main__":
    main()
