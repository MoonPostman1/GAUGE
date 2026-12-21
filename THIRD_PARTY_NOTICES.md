# GAUGE 第三方组件与许可说明

GAUGE 原创代码使用 [MIT 许可证](https://github.com/MoonPostman1/GAUGE/blob/main/LICENSE)。下列组件保留各自的版权声明和许可条款。

## 桌面版 v1.2.0

| 组件 | 用途 | 许可文件或源代码 |
| --- | --- | --- |
| Node.js 26.14.0 | 内置运行环境 | [Node.js 及其依赖的许可](https://github.com/MoonPostman1/GAUGE/blob/main/macos/LICENSE-node-v26.14.0.txt)，包内文件为 `Node-LICENSE.txt` |
| promptfoo 0.128.0 | 评测执行 | MIT，见 `promptfoo/LICENSE` |
| elkjs 0.10.0 | 业务流程图布局 | EPL-2.0，见 `elkjs/LICENSE.md`，可获取[对应版本的源代码](https://github.com/kieler/elkjs/tree/8a4fc2e11c1a184daa156cf563961bd860980c5f) |
| fflate 0.8.4 | 读取 DOCX 压缩内容 | MIT，见 `fflate/LICENSE` |
| @napi-rs/keyring 2.1.3 | 访问 macOS 钥匙串 | MIT，见 `@napi-rs/keyring/LICENSE` 和 `@napi-rs/keyring-darwin-arm64/LICENSE.third-party.md` |

在访达中右键点击 GAUGE，选择「显示包内容」，进入 `Contents/Resources/` 查看 Node.js 许可。npm 组件的相对路径从该目录下的 `app/node_modules/` 开始。各包的许可文件、版权声明及 README 随相应组件提供，部分补充条款列在本页下方。

[依赖锁文件](https://github.com/MoonPostman1/GAUGE/blob/main/Agent-Studio/package-lock.json)还包括其他平台及开发、测试所需的依赖。例如，playwright-core 1.66.0（Apache-2.0）用于浏览器自动化测试。

<details>
<summary>查看 Apple 芯片版安装包中的 216 个 npm 组件</summary>

| 组件 | 版本 | 包声明的许可 |
| --- | --- | --- |
| `@anthropic-ai/sdk` | 1.15.0 | Apache-2.0 |
| `@apidevtools/json-schema-ref-parser` | 16.1.3 | MIT |
| `@cacheable/utils` | 2.5.0 | MIT |
| `@colors/colors` | 1.5.0 | MIT |
| `@dabh/diagnostics` | 2.0.9 | MIT |
| `@esbuild/darwin-arm64` | 0.28.2 | MIT |
| `@hono/node-server` | 2.1.11 | MIT |
| `@inquirer/ansi` | 2.1.2 | MIT |
| `@inquirer/checkbox` | 5.3.2 | MIT |
| `@inquirer/confirm` | 6.4.2 | MIT |
| `@inquirer/core` | 12.1.2 | MIT |
| `@inquirer/editor` | 5.5.1 | MIT |
| `@inquirer/external-editor` | 3.1.2 | MIT |
| `@inquirer/figures` | 2.1.1 | MIT |
| `@inquirer/input` | 5.2.2 | MIT |
| `@inquirer/search` | 4.4.2 | MIT |
| `@inquirer/select` | 5.3.2 | MIT |
| `@inquirer/type` | 4.3.2 | MIT |
| `@isaacs/nonrecursive-glob-match` | 1.1.0 | BlueOak-1.0.0 |
| `@keyv/serialize` | 1.1.1 | MIT |
| `@libsql/client` | 0.18.0 | MIT |
| `@libsql/core` | 0.18.0 | MIT |
| `@libsql/darwin-arm64` | 0.5.29 | MIT |
| `@libsql/hrana-client` | 0.10.0 | MIT |
| `@libsql/isomorphic-ws` | 0.1.5 | MIT |
| `@napi-rs/keyring` | 2.1.3 | MIT |
| `@napi-rs/keyring-darwin-arm64` | 2.1.3 | MIT |
| `@neon-rs/load` | 0.0.4 | MIT |
| `@nodable/entities` | 3.1.0 | MIT |
| `@opentelemetry/api` | 1.10.0 | Apache-2.0 |
| `@opentelemetry/context-async-hooks` | 3.1.2 | Apache-2.0 |
| `@opentelemetry/core` | 3.1.2 | Apache-2.0 |
| `@opentelemetry/resources` | 3.1.2 | Apache-2.0 |
| `@opentelemetry/sdk-trace` | 3.1.2 | Apache-2.0 |
| `@opentelemetry/semantic-conventions` | 1.45.0 | Apache-2.0 |
| `@so-ric/colorspace` | 1.1.6 | MIT |
| `@socket.io/component-emitter` | 3.1.2 | MIT |
| `a-sync-waterfall` | 1.0.1 | MIT |
| `accepts` | 2.0.0 | MIT |
| `acorn` | 8.19.2 | MIT |
| `ajv` | 8.20.0 | MIT |
| `ajv-formats` | 3.0.1 | MIT |
| `ansi-regex` | 5.0.1 | MIT |
| `anynum` | 1.0.1 | MIT |
| `asap` | 2.0.6 | MIT |
| `async` | 3.2.6 | MIT |
| `balanced-match` | 4.0.4 | MIT |
| `body-parser` | 2.4.0 | MIT |
| `brace-expansion` | 5.1.5 | MIT |
| `bytes` | 3.1.2 | MIT |
| `cache-manager` | 7.2.9 | MIT |
| `call-bind-apply-helpers` | 1.0.2 | MIT |
| `call-bound` | 1.0.4 | MIT |
| `chalk` | 6.0.1 | MIT |
| `chardet` | 2.2.0 | MIT |
| `cli-cursor` | 5.0.0 | MIT |
| `cli-progress` | 3.12.0 | MIT |
| `cli-spinners` | 3.4.0 | MIT |
| `cli-table3` | 0.6.5 | MIT |
| `cli-width` | 4.1.0 | ISC |
| `commander` | 15.1.0 | MIT |
| `compressible` | 2.0.18 | MIT |
| `compression` | 1.8.2 | MIT |
| `content-disposition` | 2.0.1 | MIT |
| `cookie` | 0.7.2 | MIT |
| `cookie-signature` | 1.2.2 | MIT |
| `cors` | 2.8.6 | MIT |
| `csv-parse` | 7.0.3 | MIT |
| `csv-stringify` | 6.9.0 | MIT |
| `debug` | 2.6.9 | MIT |
| `dedent` | 1.7.2 | MIT |
| `depd` | 2.0.0 | MIT |
| `destroy` | 1.2.0 | MIT |
| `detect-libc` | 2.0.2 | Apache-2.0 |
| `drizzle-orm` | 0.45.4 | Apache-2.0 |
| `dunder-proto` | 1.0.1 | MIT |
| `ee-first` | 1.1.1 | MIT |
| `elkjs` | 0.10.0 | EPL-2.0 |
| `emoji-regex` | 8.0.0 | MIT |
| `enabled` | 2.0.0 | MIT |
| `encodeurl` | 2.0.3 | MIT |
| `engine.io` | 6.6.13 | MIT |
| `engine.io-parser` | 5.2.3 | MIT |
| `entities` | 9.0.0 | BSD-2-Clause |
| `es-define-property` | 1.0.1 | MIT |
| `es-errors` | 1.3.0 | MIT |
| `es-object-atoms` | 1.1.2 | MIT |
| `esbuild` | 0.28.2 | MIT |
| `escape-html` | 1.0.3 | MIT |
| `etag` | 1.8.1 | MIT |
| `express` | 5.3.0 | MIT |
| `exsolve` | 1.3.1 | MIT |
| `fast-deep-equal` | 3.1.3 | MIT |
| `fast-string-truncated-width` | 3.0.3 | MIT |
| `fast-string-width` | 3.0.2 | MIT |
| `fast-uri` | 3.1.9 | BSD-3-Clause |
| `fast-wrap-ansi` | 0.2.4 | MIT |
| `fast-xml-builder` | 1.3.2 | MIT |
| `fast-xml-parser` | 5.12.1 | MIT |
| `fastest-levenshtein` | 1.0.16 | MIT |
| `fflate` | 0.8.4 | MIT |
| `finalhandler` | 2.1.1 | MIT |
| `fn.name` | 1.1.0 | MIT |
| `forwarded` | 0.2.0 | MIT |
| `fresh` | 2.0.0 | MIT |
| `function-bind` | 1.1.2 | MIT |
| `get-east-asian-width` | 1.7.0 | MIT |
| `get-intrinsic` | 1.3.0 | MIT |
| `get-proto` | 1.0.1 | MIT |
| `glob` | 14.0.7 | BlueOak-1.0.0 |
| `gopd` | 1.2.0 | MIT |
| `has-symbols` | 1.1.0 | MIT |
| `hashery` | 1.5.1 | MIT |
| `hasown` | 2.0.4 | MIT |
| `hono` | 4.13.27 | MIT |
| `hookified` | 1.15.1 | MIT |
| `http-errors` | 2.0.1 | MIT |
| `http-z` | 8.1.1 | MIT |
| `iconv-lite` | 0.7.3 | MIT |
| `inherits` | 2.0.4 | ISC |
| `ipaddr.js` | 1.9.1 | MIT |
| `is-fullwidth-code-point` | 3.0.0 | MIT |
| `is-interactive` | 2.0.0 | MIT |
| `is-promise` | 4.0.0 | MIT |
| `is-stream` | 2.0.1 | MIT |
| `is-unicode-supported` | 2.1.0 | MIT |
| `is-unsafe` | 2.0.3 | MIT |
| `js-base64` | 3.9.10 | BSD-3-Clause |
| `js-rouge` | 3.2.3 | MIT |
| `js-yaml` | 5.5.0 | MIT |
| `json-schema-traverse` | 1.0.0 | MIT |
| `keyv` | 6.2.0 | MIT |
| `keyv-file` | 5.3.5 | MIT |
| `kuler` | 2.0.0 | MIT |
| `libsql` | 0.5.29 | MIT |
| `log-symbols` | 7.0.1 | MIT |
| `logform` | 2.7.0 | MIT |
| `lru-cache` | 11.6.0 | BlueOak-1.0.0 |
| `math-intrinsics` | 1.1.0 | MIT |
| `media-typer` | 1.1.1 | MIT |
| `merge-descriptors` | 2.0.0 | MIT |
| `mime-db` | 1.54.0 | MIT |
| `mime-types` | 3.0.2 | MIT |
| `mimic-function` | 5.0.1 | MIT |
| `minimatch` | 11.0.13 | BlueOak-1.0.0 |
| `minipass` | 7.1.3 | BlueOak-1.0.0 |
| `ms` | 2.0.0 | MIT |
| `mute-stream` | 3.0.0 | ISC |
| `negotiator` | 0.6.5 | MIT |
| `nunjucks` | 3.2.4 | BSD-2-Clause |
| `object-assign` | 4.1.1 | MIT |
| `object-inspect` | 1.14.0 | MIT |
| `on-finished` | 2.4.2 | MIT |
| `on-headers` | 1.1.0 | MIT |
| `once` | 1.4.0 | ISC |
| `one-time` | 1.0.0 | MIT |
| `onetime` | 7.0.0 | MIT |
| `openai` | 7.76.0 | Apache-2.0 |
| `opener` | 1.5.2 | (WTFPL OR MIT) |
| `ora` | 10.0.0 | MIT |
| `parse5` | 8.1.1 | MIT |
| `parseurl` | 1.3.3 | MIT |
| `path-expression-matcher` | 1.6.2 | MIT |
| `path-scurry` | 3.0.3 | BlueOak-1.0.0 |
| `path-to-regexp` | 8.4.2 | MIT |
| `promise-limit` | 2.7.0 | ISC |
| `promptfoo` | 0.128.0 | MIT |
| `proxy-addr` | 2.0.8 | MIT |
| `proxy-from-env` | 2.1.0 | MIT |
| `python-shell` | 5.0.0 | MIT |
| `qs` | 6.17.2 | BSD-3-Clause |
| `range-parser` | 1.3.0 | MIT |
| `raw-body` | 3.0.2 | MIT |
| `readable-stream` | 3.6.2 | MIT |
| `restore-cursor` | 5.1.0 | MIT |
| `rfdc` | 1.4.1 | MIT |
| `router` | 2.3.0 | MIT |
| `safe-buffer` | 5.2.1 | MIT |
| `safe-stable-stringify` | 2.5.0 | MIT |
| `safer-buffer` | 2.1.2 | MIT |
| `saxes` | 6.0.0 | ISC |
| `semver` | 7.8.6 | ISC |
| `send` | 1.2.1 | MIT |
| `serve-static` | 2.2.1 | MIT |
| `setprototypeof` | 1.2.0 | ISC |
| `side-channel` | 1.1.1 | MIT |
| `side-channel-list` | 1.0.1 | MIT |
| `side-channel-map` | 1.0.1 | MIT |
| `side-channel-weakmap` | 1.0.2 | MIT |
| `signal-exit` | 4.1.0 | ISC |
| `socket.io` | 4.8.4 | MIT |
| `socket.io-adapter` | 2.5.9 | MIT |
| `socket.io-parser` | 4.2.7 | MIT |
| `stack-trace` | 0.0.10 | MIT |
| `standardwebhooks` | 1.4.2 | MIT |
| `statuses` | 2.0.2 | MIT |
| `stdin-discarder` | 0.3.2 | MIT |
| `string-width` | 4.2.3 | MIT |
| `strip-ansi` | 6.0.1 | MIT |
| `strnum` | 2.5.1 | MIT |
| `toidentifier` | 1.0.1 | MIT |
| `triple-beam` | 1.4.1 | MIT |
| `tsx` | 4.23.16 | MIT |
| `type-is` | 2.1.0 | MIT |
| `undici` | 7.30.5 | MIT |
| `unpipe` | 1.0.0 | MIT |
| `util-deprecate` | 1.0.2 | MIT |
| `vary` | 1.1.2 | MIT |
| `winston` | 3.19.0 | MIT |
| `winston-transport` | 4.9.0 | MIT |
| `wrappy` | 1.0.2 | ISC |
| `ws` | 8.23.3 | MIT |
| `xml-naming` | 0.3.1 | MIT |
| `xmlchars` | 2.2.0 | MIT |
| `yoctocolors` | 2.2.0 | MIT |
| `zod` | 4.6.7 | MIT |

</details>

## 补充许可与版权声明

python-shell 5.0.0 的 MIT 许可见 `python-shell/README.md`。以下内容供查阅未在对应 npm 包根目录单独附带许可文件的组件。

<details>
<summary>@esbuild/darwin-arm64 0.28.2 · MIT</summary>

[上游项目](https://github.com/evanw/esbuild/tree/609683d892977362a0f99026cb74b96263d728a9)

~~~text
MIT License

Copyright (c) 2020 Evan Wallace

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
~~~

</details>

<details>
<summary>@libsql/client、@libsql/core 0.18.0 · MIT</summary>

[上游项目](https://github.com/tursodatabase/libsql-client-ts/tree/9496c782af413f6380235c7f5d0c97b5371f49b7)

~~~text
MIT License

Copyright (c) 2023 libSQL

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
~~~

</details>

<details>
<summary>@libsql/darwin-arm64 0.5.29 · MIT</summary>

[上游项目](https://github.com/tursodatabase/libsql-js/tree/v0.5.29)

~~~text
The MIT License (MIT)

Copyright (c) 2017 Joshua Wise
Copyright (c) 2023 Pekka Enberg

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
~~~

</details>

<details>
<summary>@libsql/isomorphic-ws 0.1.5 · MIT</summary>

[上游项目](https://github.com/libsql/isomorphic-ts/tree/87331abc53d4e77deb2f3d6384438d4804a07e0a)

~~~text
MIT License

Copyright 2023 the sqld authors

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
~~~

</details>

<details>
<summary>@nodable/entities 3.1.0 · MIT</summary>

[上游项目](https://github.com/nodable/val-parsers/tree/ac48e7ea591da372be023a481875c747535812b3)

~~~text
MIT License

Copyright (c) 2026 Nodable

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
~~~

</details>

<details>
<summary>drizzle-orm 0.45.4 · Apache-2.0</summary>

[上游项目](https://github.com/drizzle-team/drizzle-orm)

~~~text
                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright [yyyy] [name of copyright owner]

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
~~~

</details>

<details>
<summary>promise-limit 2.7.0 · ISC</summary>

[上游项目](https://github.com/featurist/promise-limit/tree/5b911ce33253ec0a7ea9cf079d8c0434efbe3244)

包作者为 Tim Macfarlane，包清单声明采用 [ISC 许可](https://spdx.org/licenses/ISC.html)。

~~~text
Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY
AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR
OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.
~~~

</details>

<details>
<summary>saxes 6.0.0 · ISC</summary>

[上游项目](https://github.com/lddubeau/saxes/tree/211fa0ebec9b628affc09219199639887174bfc3)

~~~text
The ISC License

Copyright (c) Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR
IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

====

The following license is the one that governed sax, from which saxes
was forked. Isaac Schlueter is not *directly* involved with saxes so
don't go bugging him for saxes issues.

The ISC License

Copyright (c) Isaac Z. Schlueter and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR
IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

====

`String.fromCodePoint` by Mathias Bynens is no longer used, but it can
still be found in old commits. It was once used according to terms of
MIT License, as follows:

    Copyright Mathias Bynens <https://mathiasbynens.be/>

    Permission is hereby granted, free of charge, to any person obtaining
    a copy of this software and associated documentation files (the
    "Software"), to deal in the Software without restriction, including
    without limitation the rights to use, copy, modify, merge, publish,
    distribute, sublicense, and/or sell copies of the Software, and to
    permit persons to whom the Software is furnished to do so, subject to
    the following conditions:

    The above copyright notice and this permission notice shall be
    included in all copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
    EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
    MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
    NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
    LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
    OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
    WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
~~~

</details>
