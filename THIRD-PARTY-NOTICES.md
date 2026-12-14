# Third-party notices

The `dsh-uxml-preview` build bundles `uxml-preview`, `yoga-layout` (including
Yoga's inline WebAssembly), and `saxes` and `xmlchars` (used by the SVG check of
`uxml-preview/svg`) in `lib/client.js`. This notice and
`LICENSE` accompany the installable bundle.

## uxml-preview

- Version: 0.9.0
- Upstream: https://github.com/ReuHomi/uxml-preview
- License: Apache-2.0 (see `LICENSE`)

The Yoga notice below is retained from the upstream `uxml-preview` notices.

## yoga-layout

- Version: 3.2.1
- Upstream: https://github.com/facebook/yoga
- Declared license: MIT (`"license": "MIT"` in its `package.json`; every shipped
  source file carries the Meta copyright header below)

> Note: the published npm package does not include a `LICENSE` file. The
> permission notice below is the standard MIT text, matching the license the
> package declares and the header its sources carry.

```
Copyright (c) Meta Platforms, Inc. and affiliates.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## saxes

- Version: 6.0.0
- Upstream: https://github.com/lddubeau/saxes
- Declared license: ISC (`"license": "ISC"` in its `package.json`; author
  Louis-Dominique Dubeau)

> Note: the published npm package does not include a `LICENSE` file. The
> permission notice below is the standard ISC text, matching the license the
> package declares.

```
Copyright (c) Louis-Dominique Dubeau and contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
```

## xmlchars

- Version: 2.2.0
- Upstream: https://github.com/lddubeau/xmlchars
- License: MIT (text from the package's `LICENSE`)

```
Copyright Louis-Dominique Dubeau and contributors to xmlchars

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

The build tool and test code are not part of the installable bundle.

## Files in this repository that are not in the npm package

The npm package ships only `lib/`, the locales, the patch, the icon and these notices.
The files below live in the repository for the example and the README, and are not covered
by this project's Apache-2.0 license where noted.

- `examples/loadout/fonts/Rajdhani-*.ttf`: Rajdhani, Copyright (c) 2014 Indian Type Foundry,
  under the SIL Open Font License 1.1. The license text is `examples/loadout/fonts/OFL.txt`.
- `examples/loadout/icons/whale-mark.svg`: the whale from the DeepSeek logo. It is a trademark of
  its owner, used here only as sample artwork, and **not** licensed under Apache-2.0.
- `examples/loadout/whale.svg`, `examples/loadout/news.svg` and the screenshots in `docs/images/`:
  illustrations of a meme fan character, included as sample artwork. This project claims no
  copyright in the character or its design.
- The other example files (UXML, USS, `terrain.svg`, `rings.svg` and the icons other than
  `whale-mark.svg`) are original to this project and fall under its Apache-2.0 license.
