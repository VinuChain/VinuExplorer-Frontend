# Upstream provenance log

This log covers this fork's commits after its fork base `fba6438be`, up to the commit
named under [Log](#log). It records the outcome of comparing them with upstream
`blockscout/frontend` code from past the licence ceiling `v2.7.1`. The rule itself is in
[`FORK.md`](FORK.md) §9: don't merge, copy or port anything from past the ceiling, except
an allow-listed commit.

The [licence guard](FORK.md#licence-guard) checks commit SHAs and the licence marker. It
can't recognise copied code, because a cherry-pick, squash or rewrite gets a new SHA and
can carry any date. This log is the record for that.

## Verdicts

- **original**: the checks below, and reading our side of every match they gave, showed no
  sign of upstream code from past the ceiling. The checks can miss some (see
  [Limits](#limits)). They notice older upstream code, which the rule allows, only where it
  kept its commit SHA.
- **upstream import**: upstream's work, from at or before the ceiling or allow-listed. A
  commit of ours that is allow-listed only because upstream merged it stays "original".

Other verdicts describe the decision in the table.

## How each commit is checked

The commits are checked whatever their date, against all upstream commits past the ceiling
that are on upstream's branches or tags at the time:

1. **Patch ids:** is a commit the same change as an upstream one, under another SHA? Merges
   have no patch id, so this check leaves them out.
2. **Identical files:** is any file version that our commits brought in, merges included,
   byte for byte the same as one that upstream first had past the ceiling? Each such
   version is traced once, to the first of our commits that has it.
3. **Added lines:** does a commit add lines that upstream added past the ceiling and never
   in the history of `v2.7.1`? Lines are trimmed at both ends, and only those of 30
   characters or more count. A merge counts only for lines that it adds itself.
4. **Merges:** does a merge bring in upstream commits, or change anything itself?

A match is a question, not a verdict: two projects can make the same small change. We then
read our side of each match and find out where it came from. We don't read upstream code
from past the ceiling.

The tool that runs these checks is not in this repo.

### Limits

The added-lines check finds some squashed or edited copies, not all. It misses short lines,
rewritten lines, and lines that upstream also had before the ceiling. No check sees
upstream work that is not on one of its branches or tags at the time.

New commits are added at each quarterly upstream triage, with the same checks.

## Log

Checked on 2026-12-26 at `a379babe3a`: all 293 commits in `fba6438be..a379babe3a`. Later
commits are not covered yet. Upstream `main` was at `a9016e5e96`.

| # | Commit | Date | Verdict |
| --- | --- | --- | --- |
| 1 | `0ddad3c763` | 2025-12-15 | original |
| 2 | `64fb6486ce` | 2026-01-16 | original |
| 3 | `a4a58969cc` | 2026-04-11 | original |
| 4 | `9c8f78563c` | 2026-04-11 | original |
| 5 | `2892191e06` | 2026-04-13 | original |
| 6 | `305cd4b495` | 2026-04-13 | original |
| 7 | `0facae9446` | 2026-04-13 | original |
| 8 | `d01fdddaec` | 2026-04-13 | original |
| 9 | `8753e9a41c` | 2026-04-13 | original |
| 10 | `4f1cb8ee0f` | 2026-04-13 | original |
| 11 | `4ee06a634f` | 2026-04-13 | original |
| 12 | `5d8f35ab66` | 2026-04-13 | original |
| 13 | `e9aef88601` | 2026-04-14 | original |
| 14 | `c978ad5552` | 2026-04-14 | original |
| 15 | `a18ecfa1dd` | 2026-04-14 | original |
| 16 | `159ce3693a` | 2026-04-14 | original |
| 17 | `dd7418cb33` | 2026-04-14 | original |
| 18 | `082daf6faa` | 2026-04-14 | original |
| 19 | `6abebd844a` | 2026-04-14 | original |
| 20 | `cad28467ac` | 2026-04-16 | original |
| 21 | `fc19fe45d7` | 2026-04-16 | original |
| 22 | `9d1dc5a2e1` | 2026-04-17 | original |
| 23 | `d5c708325c` | 2026-04-17 | original |
| 24 | `4b192cd8ff` | 2026-04-17 | original |
| 25 | `78e0e21f05` | 2026-04-17 | original |
| 26 | `688c349720` | 2026-04-17 | original |
| 27 | `ef979a14b6` | 2026-04-17 | original |
| 28 | `7347c00be5` | 2026-04-17 | original |
| 29 | `f81ae04689` | 2026-04-23 | original |
| 30 | `1ed83f15ba` | 2026-04-23 | original |
| 31 | `ad6cb06c8c` | 2026-04-23 | original |
| 32 | `d19f5ceeda` | 2026-04-24 | original |
| 33 | `885dda6747` | 2026-04-30 | original |
| 34 | `5cfaf83925` | 2026-04-30 | original |
| 35 | `a7696576b5` | 2026-04-30 | original |
| 36 | `0f22f42920` | 2026-05-07 | original |
| 37 | `808d996a8f` | 2026-05-08 | original |
| 38 | `7f42564461` | 2026-05-08 | original |
| 39 | `24793eac25` | 2026-05-08 | original |
| 40 | `d1508ec999` | 2026-05-08 | original |
| 41 | `c4e89524c1` | 2026-05-08 | original |
| 42 | `7f548636e0` | 2026-05-08 | original |
| 43 | `ffdea44fb6` | 2026-05-08 | original |
| 44 | `4cd383a781` | 2026-05-08 | original |
| 45 | `05c32e28d9` | 2026-05-08 | original |
| 46 | `f7b1b5f77e` | 2026-05-08 | original |
| 47 | `c159c75179` | 2026-05-08 | original |
| 48 | `cc5359f469` | 2026-05-15 | original |
| 49 | `4731a1d2f1` | 2026-05-16 | original |
| 50 | `75cba75ca9` | 2026-05-17 | original |
| 51 | `f8e094aee7` | 2026-05-17 | original |
| 52 | `5b4a991515` | 2026-05-18 | original |
| 53 | `8f55c0101d` | 2026-05-18 | original |
| 54 | `95a11dca98` | 2026-05-18 | original |
| 55 | `d75520aebb` | 2026-05-18 | original |
| 56 | `ace2217bd9` | 2026-05-19 | original |
| 57 | `700cc752b8` | 2026-05-19 | original |
| 58 | `fbc13668e4` | 2026-05-19 | original |
| 59 | `1744058e4c` | 2026-05-19 | original |
| 60 | `dfcfe59cd9` | 2026-05-19 | original |
| 61 | `c7c9a35ee2` | 2026-05-19 | original |
| 62 | `3e473234cb` | 2026-05-19 | original |
| 63 | `253875fd41` | 2026-05-19 | original |
| 64 | `91cb60e2cd` | 2026-05-19 | original (merge of fork commits) |
| 65 | `e489ab4791` | 2026-05-19 | original |
| 66 | `aaafeee582` | 2026-05-20 | original |
| 67 | `fb39c75a64` | 2026-05-20 | original (merge of fork commits) |
| 68 | `bfd72b1dd2` | 2026-05-20 | original |
| 69 | `edeec2da34` | 2026-05-20 | original |
| 70 | `0a6ef784bc` | 2026-05-20 | original |
| 71 | `a6b773088c` | 2026-05-20 | original |
| 72 | `d9d41238eb` | 2026-05-20 | original |
| 73 | `53b0dec22e` | 2026-05-20 | original (merge of fork commits) |
| 74 | `a3f5a3e9d7` | 2026-05-20 | original |
| 75 | `8ba6927f6a` | 2026-05-20 | original |
| 76 | `e2a711d21b` | 2026-05-20 | original |
| 77 | `3eaf94b03b` | 2026-05-20 | original |
| 78 | `7f0ff0017b` | 2026-05-20 | original |
| 79 | `24c9a7fd8d` | 2026-05-20 | original (merge of fork commits) |
| 80 | `eecdcb0ea5` | 2026-05-20 | original |
| 81 | `a4ce157c80` | 2026-05-20 | original |
| 82 | `bd49f73df2` | 2026-05-21 | original |
| 83 | `9bf1da9bc1` | 2026-05-21 | original |
| 84 | `91ea5d1526` | 2026-05-21 | original |
| 85 | `1113b7afe6` | 2026-05-21 | original |
| 86 | `6adf0c1bda` | 2026-05-21 | original |
| 87 | `38ad84d03a` | 2026-05-21 | original |
| 88 | `becd572cb9` | 2026-05-21 | original |
| 89 | `c3c8749cf7` | 2026-05-21 | original |
| 90 | `6bc366510d` | 2026-05-21 | original |
| 91 | `5b520fb53e` | 2026-05-21 | original |
| 92 | `a056beb3b8` | 2026-05-21 | original |
| 93 | `4b30f108f1` | 2026-05-21 | original (merge of fork commits) |
| 94 | `12656a7a9a` | 2026-05-21 | original |
| 95 | `d05bc2d331` | 2026-05-21 | original (merge of fork commits) |
| 96 | `2da4fdd915` | 2026-05-21 | original (merge of fork commits) |
| 97 | `33f7bcf0b9` | 2026-05-21 | original |
| 98 | `aa077ce57a` | 2026-05-21 | original |
| 99 | `bb47e44aee` | 2026-05-21 | original |
| 100 | `2b44e3f141` | 2026-05-21 | original |
| 101 | `3bfc9c826f` | 2026-05-21 | original |
| 102 | `b923ade553` | 2026-05-21 | original |
| 103 | `19b79c824e` | 2026-05-21 | original |
| 104 | `3be091e30c` | 2026-05-21 | original |
| 105 | `5fffb74680` | 2026-05-21 | original |
| 106 | `de44d4ecca` | 2026-05-21 | original |
| 107 | `40c7323bb9` | 2026-05-21 | original |
| 108 | `bdaf5764bd` | 2026-05-21 | original |
| 109 | `0500f4252e` | 2026-05-21 | original |
| 110 | `78474cd117` | 2026-05-21 | original |
| 111 | `eca39bab9a` | 2026-05-21 | original |
| 112 | `0729d4ae90` | 2026-05-21 | original |
| 113 | `8c2febbb00` | 2026-05-21 | original |
| 114 | `86057c9443` | 2026-05-21 | original |
| 115 | `dc6fee38cd` | 2026-05-21 | original |
| 116 | `ae3445130f` | 2026-05-21 | original |
| 117 | `2af78d5734` | 2026-05-21 | original |
| 118 | `0a4f3b3601` | 2026-05-21 | original |
| 119 | `1a37720b32` | 2026-05-21 | original |
| 120 | `299d098dbb` | 2026-05-21 | original |
| 121 | `9afbe86647` | 2026-05-21 | original |
| 122 | `0d06f8587c` | 2026-05-21 | original (merge of fork commits) |
| 123 | `e504c99f8a` | 2026-05-21 | original |
| 124 | `678e8737f5` | 2026-05-21 | original |
| 125 | `cd1808eebd` | 2026-05-22 | original |
| 126 | `f41ba9abfe` | 2026-05-22 | original |
| 127 | `8ca5f589f0` | 2026-05-22 | original |
| 128 | `2fd18004bb` | 2026-05-22 | original |
| 129 | `b5736623c4` | 2026-05-22 | original |
| 130 | `52cf53e1d8` | 2026-05-22 | original |
| 131 | `57dbac7a18` | 2026-05-22 | original |
| 132 | `b7d5adb3dc` | 2026-05-22 | original |
| 133 | `968e49a95c` | 2026-05-22 | original |
| 134 | `36755cdcd3` | 2026-05-22 | original |
| 135 | `7eca6ce334` | 2026-05-22 | original |
| 136 | `b42c522fb6` | 2026-05-22 | original |
| 137 | `fd1c213213` | 2026-05-22 | original |
| 138 | `574cbe530a` | 2026-05-22 | original |
| 139 | `d866199b02` | 2026-05-22 | original |
| 140 | `e97aa443ab` | 2026-05-23 | original |
| 141 | `2e3ca319d3` | 2026-05-23 | original |
| 142 | `d5bb908b81` | 2026-05-23 | original |
| 143 | `fb7b41607a` | 2026-05-23 | original |
| 144 | `ffc1153dcb` | 2026-05-23 | original |
| 145 | `9f12effb9b` | 2026-05-23 | original |
| 146 | `0f82ff2810` | 2026-05-24 | original |
| 147 | `ffefc61a98` | 2026-05-24 | original |
| 148 | `76b602fbb2` | 2026-05-24 | original |
| 149 | `af2b5f4376` | 2026-05-24 | original |
| 150 | `a335781af2` | 2026-05-25 | original (merge of fork commits) |
| 151 | `df6ffe6f79` | 2026-05-25 | original |
| 152 | `02f7979271` | 2026-05-25 | original |
| 153 | `6f23cfeb48` | 2026-05-25 | original |
| 154 | `3feb4dda1d` | 2026-05-25 | original |
| 155 | `f7038c0022` | 2026-05-25 | original |
| 156 | `a783b238db` | 2026-05-25 | original |
| 157 | `9c93d814fe` | 2026-05-25 | original |
| 158 | `d6cbd7ee23` | 2026-05-25 | original |
| 159 | `77cd9a6856` | 2026-05-25 | original |
| 160 | `cd6d15638e` | 2026-05-26 | original |
| 161 | `98cc699fd6` | 2026-05-26 | original |
| 162 | `26a0d50aa6` | 2026-05-26 | original |
| 163 | `e57a88974d` | 2026-05-26 | original |
| 164 | `8c208e9135` | 2026-05-26 | original |
| 165 | `ce047a7875` | 2026-05-26 | original |
| 166 | `f896a725fd` | 2026-05-27 | original |
| 167 | `455009077b` | 2026-05-27 | original |
| 168 | `7a51cbf5f0` | 2026-05-27 | original |
| 169 | `54115e477e` | 2026-05-27 | original |
| 170 | `11fd402533` | 2026-06-10 | original |
| 171 | `afd7e7b1d5` | 2026-06-10 | original |
| 172 | `4bbdf23496` | 2026-06-10 | original |
| 173 | `51ceda9bda` | 2026-06-10 | original |
| 174 | `561384c476` | 2026-06-10 | original |
| 175 | `fd9568f0fc` | 2026-06-10 | original |
| 176 | `6dbbe409a8` | 2026-06-10 | original |
| 177 | `929d306d12` | 2026-06-10 | original |
| 178 | `ccabfb6016` | 2026-06-11 | original |
| 179 | `ea972ca885` | 2026-06-12 | original |
| 180 | `6c16636c80` | 2026-06-14 | original |
| 181 | `8129a6c4fb` | 2026-06-15 | original |
| 182 | `bf1cd20d60` | 2026-06-15 | original |
| 183 | `d18401dcd7` | 2026-06-17 | original |
| 184 | `f18b4159a7` | 2026-06-18 | original |
| 185 | `acc4549fc3` | 2026-06-19 | original |
| 186 | `642fe67a45` | 2026-07-07 | original |
| 187 | `2ed9e63ea8` | 2026-07-07 | original |
| 188 | `c6eb43b07a` | 2026-07-08 | original |
| 189 | `557c3091e2` | 2026-07-08 | original |
| 190 | `00d503f0d9` | 2026-07-08 | original |
| 191 | `f215604255` | 2026-07-08 | original |
| 192 | `dee7addbc1` | 2026-07-08 | original (merge of fork commits) |
| 193 | `08d9f69fdd` | 2026-07-09 | original |
| 194 | `6d78d167bb` | 2026-07-09 | original |
| 195 | `5f788f8369` | 2026-07-09 | original (merge of fork commits) |
| 196 | `5f1346f691` | 2026-07-09 | original |
| 197 | `ecb886245b` | 2026-07-12 | original |
| 198 | `7357cd7db1` | 2026-07-17 | original |
| 199 | `5a522308d2` | 2026-07-17 | original |
| 200 | `453ccbb100` | 2026-07-17 | original |
| 201 | `dfaac8d00e` | 2026-07-17 | original |
| 202 | `7023208157` | 2026-07-18 | original (merge of fork commits) |
| 203 | `6a280b26c3` | 2026-07-22 | original |
| 204 | `b45a8bea83` | 2026-07-28 | original |
| 205 | `8bdb180bff` | 2026-07-28 | original |
| 206 | `2f4229ee10` | 2026-07-28 | original |
| 207 | `73d0ac6d6f` | 2026-07-28 | original |
| 208 | `6a8d062c6a` | 2026-07-28 | original |
| 209 | `2074b385e7` | 2026-07-28 | original |
| 210 | `0c3d22b7dc` | 2026-07-28 | original |
| 211 | `9e79eb7744` | 2026-07-28 | original |
| 212 | `e54da484ec` | 2026-07-28 | original |
| 213 | `15b8aa6e9f` | 2026-07-28 | original (merge of fork commits) |
| 214 | `4680c713ae` | 2026-08-06 | original |
| 215 | `6de518cdad` | 2026-08-11 | original |
| 216 | `9ef3bbfc8b` | 2026-08-28 | original |
| 217 | `42b26f79bb` | 2026-08-28 | original |
| 218 | `3d70ab19e8` | 2026-08-28 | original |
| 219 | `88bb67683b` | 2026-08-28 | original |
| 220 | `580ffc8d74` | 2026-08-28 | original |
| 221 | `0482da1549` | 2026-08-29 | original |
| 222 | `5754f9b0a6` | 2026-08-29 | original |
| 223 | `a286b379fe` | 2026-08-29 | original |
| 224 | `717839ef2b` | 2026-08-29 | original |
| 225 | `48eaece00f` | 2026-08-29 | original |
| 226 | `305b265167` | 2026-08-29 | original |
| 227 | `cc01fc74a9` | 2026-08-29 | original |
| 228 | `bb29f26289` | 2026-08-30 | original |
| 229 | `d6f5c1cb62` | 2026-08-30 | original |
| 230 | `a6fa1c7e03` | 2026-08-30 | original |
| 231 | `237577e18a` | 2026-08-30 | original |
| 232 | `330830107a` | 2026-09-14 | original |
| 233 | `59611f1e99` | 2026-09-14 | original |
| 234 | `782614d081` | 2026-09-14 | original |
| 235 | `5d116d8820` | 2026-09-14 | original (merge of fork commits) |
| 236 | `7c4750f1c2` | 2026-09-14 | original |
| 237 | `8a96036aa6` | 2026-09-14 | original (merge of fork commits) |
| 238 | `f50e070795` | 2026-09-15 | original |
| 239 | `183c08f9e9` | 2026-09-15 | original (merge of fork commits) |
| 240 | `269ac5ccce` | 2026-10-06 | original |
| 241 | `02b5a0c7b6` | 2026-10-26 | original |
| 242 | `1e6802539d` | 2026-11-02 | original |
| 243 | `f4c096ff22` | 2026-11-13 | Didn't meet our licence rule, removed. |
| 244 | `6e6e2bdcd8` | 2026-11-15 | original |
| 245 | `c5690bc48d` | 2026-11-16 | original |
| 246 | `82e063eaf1` | 2026-11-16 | original |
| 247 | `643a8d3488` | 2026-11-16 | original |
| 248 | `b824739872` | 2026-11-18 | original |
| 249 | `c3ef7f7ca2` | 2026-11-18 | original |
| 250 | `3b5a90cd37` | 2026-11-18 | original |
| 251 | `77a00150c2` | 2026-11-19 | original |
| 252 | `1cafa0bfab` | 2026-12-18 | original |
| 253 | `72e55210c2` | 2026-12-19 | original |
| 254 | `df5b0069c5` | 2026-12-21 | original |
| 255 | `33580ac951` | 2026-12-24 | original |
| 256 | `6458d87079` | 2026-12-25 | original |
| 257 | `17bb8d23ff` | 2026-12-25 | original |
| 258 | `6cda8801ff` | 2026-12-26 | original |
| 259 | `897c255185` | 2026-12-26 | original |
| 260 | `571ca59b2c` | 2026-12-26 | original |
| 261 | `c136862326` | 2026-12-25 | original |
| 262 | `56440ba5f0` | 2026-12-25 | original |
| 263 | `30a8e94f43` | 2026-12-25 | original |
| 264 | `d79a19568f` | 2026-12-25 | original |
| 265 | `ba059a3a17` | 2026-12-25 | original |
| 266 | `c96dee6fae` | 2026-12-25 | original |
| 267 | `1880efbdaa` | 2026-12-25 | original |
| 268 | `b814381c0c` | 2026-12-26 | original (merge of fork commits) |
| 269 | `882aa06e0f` | 2026-12-25 | original |
| 270 | `95a41a6c67` | 2026-12-25 | original |
| 271 | `5da3390dab` | 2026-12-25 | original (merge of fork commits) |
| 272 | `b520537b61` | 2026-12-25 | original |
| 273 | `7991dad558` | 2026-12-25 | original |
| 274 | `a6db63cdb3` | 2026-12-25 | original |
| 275 | `a1f930daf1` | 2026-12-25 | original (merge of fork commits) |
| 276 | `ee11c7d049` | 2026-12-26 | original |
| 277 | `62e95ed280` | 2026-12-26 | original |
| 278 | `e6f36b6705` | 2026-12-26 | original |
| 279 | `f693c547c3` | 2026-12-26 | original |
| 280 | `c96a1bd038` | 2026-12-26 | original |
| 281 | `56163b146f` | 2026-12-26 | original |
| 282 | `ef4819b7f7` | 2026-12-26 | original |
| 283 | `c7e3ae0e04` | 2026-12-26 | original |
| 284 | `b25fd8d50e` | 2026-12-26 | original |
| 285 | `999349ddd4` | 2026-12-26 | original |
| 286 | `5e8334feb1` | 2026-12-26 | original |
| 287 | `1edb5cfec2` | 2026-12-26 | original |
| 288 | `070453ea88` | 2026-12-26 | original |
| 289 | `559dd5176a` | 2026-12-26 | original |
| 290 | `ef21e9e369` | 2026-12-26 | original (merge of fork commits) |
| 291 | `46926aa26b` | 2026-12-26 | original |
| 292 | `898bf51917` | 2026-12-26 | original |
| 293 | `a379babe3a` | 2026-12-26 | original |
