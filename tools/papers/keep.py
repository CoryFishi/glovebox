"""Puts what make.ts made from repo/ where it belongs: python -I -X utf8 keep.py <folder that make.ts filled>

The papers of the tests go to test/papers, each with its truth next to it, and the receipt of the demo to
public/scan/pretend. It needs Pillow, and pypdf with cryptography for the PDF with a password. That one is encrypted
with new random numbers every time, so it is never the same file twice.
"""

import json
import os
import shutil
import sys

from PIL import Image
from pypdf import PdfReader, PdfWriter

PROJECT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
PASSWORD = '85999'  # Insurers like to take the ZIP code.
RECEIPT_BYTES = 150_000


def main(made):
    for name in sorted(os.listdir(made)):
        place = keep_receipt(f'{made}/{name}') if name == 'receipt' else keep_test(f'{made}/{name}', name)
        print(f'{os.path.getsize(place) / 1000:6.0f} KB  {os.path.relpath(place, PROJECT)}')


def keep_test(folder, name):
    place = f'{PROJECT}/test/papers/{name}'
    os.makedirs(os.path.dirname(place), exist_ok=True)
    truth = read(f'{folder}/truth.json')
    if os.path.exists(f'{folder}/photo-usual.jpg'):
        file = f'{place}.jpg'
        shutil.copyfile(f'{folder}/photo-usual.jpg', file)
        truth['corners'] = read(f'{folder}/photo-usual.corners.json')
    else:
        file = f'{place}.pdf'
        shutil.copyfile(f'{folder}/paper.pdf', file)
        if name == 'locked':
            lock(file)
            truth['password'] = PASSWORD
    with open(f'{place}.json', 'w', encoding='utf8', newline='\n') as out:
        json.dump(truth, out, ensure_ascii=False, indent=1)
        out.write('\n')
    return file


def lock(path):
    writer = PdfWriter(clone_from=PdfReader(path))
    writer.encrypt(PASSWORD, algorithm='AES-256')
    writer.write(path)


def keep_receipt(folder):
    file = f'{PROJECT}/public/scan/pretend/receipt.webp'
    os.makedirs(os.path.dirname(file), exist_ok=True)
    photo = Image.open(f'{folder}/photo-good.jpg').resize((1200, 1600), Image.Resampling.LANCZOS)
    for quality in range(90, 40, -2):
        photo.save(file, quality=quality, method=6)
        if os.path.getsize(file) <= RECEIPT_BYTES:
            return file
    raise SystemExit('The receipt doesn’t get small enough')


def read(path):
    with open(path, encoding='utf8') as file:
        return json.load(file)


if __name__ == '__main__':
    main(sys.argv[1])
