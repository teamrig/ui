# Changelog

## [0.92.1](https://github.com/teamrig/ui/compare/teamrig-ui-v0.92.0...teamrig-ui-v0.92.1) (2026-12-29)


### Bug Fixes

* **ui:** the terminal UI looks its programs up on PATH only under Windows (T8023) ([5ee9bab](https://github.com/teamrig/ui/commit/5ee9bab04ab912ae1ed847e0a9f7e181f844a40b))

## [0.92.0](https://github.com/teamrig/ui/compare/teamrig-ui-v0.91.0...teamrig-ui-v0.92.0) (2026-12-29)


### Features

* **document-source:** take the area's inbox from its published file, with no run (T7917) ([21f05a8](https://github.com/teamrig/ui/commit/21f05a87ee8a554d1e303fcbbb5d82fdd6857f8f))
* **index-watch:** one look at the publisher's index tells every view what moved (T7801) ([8c7baf8](https://github.com/teamrig/ui/commit/8c7baf81791130d42da07461026d1f0fe655fc92))
* **meetings:** draw a meeting press at once and take it back on a refusal (T7888) ([4a1e32c](https://github.com/teamrig/ui/commit/4a1e32c224e88fd304b72bc0958a08454c67aaa6))
* **meetings:** draw the meetings from the published file as soon as it moves (T7917) ([b2ff04c](https://github.com/teamrig/ui/commit/b2ff04cbee50397e61fcbc95812b30a09597352f))
* **meetings:** list the ended meetings apart, with when each was held (T7917) ([497adaf](https://github.com/teamrig/ui/commit/497adaff6984e749483d2f1946c110527bd2129f))
* **overview:** the leaders' budget holds on the Overview tab (T5682) ([460525c](https://github.com/teamrig/ui/commit/460525cb76bd425a90bedfeac20eb85cd7a2ce2c))
* **published:** keep when each published document and inbox was built (T7801) ([2b4d278](https://github.com/teamrig/ui/commit/2b4d278757e4a9963c144a19492574ff57bc01de))
* **refresher:** an index move reads after a second, not the gap a run keeps (T7917) ([b3f9f3b](https://github.com/teamrig/ui/commit/b3f9f3b9f0e045d7c7dd680712c1a879c7f8f8a2))
* **register:** a move of the published index is drawn by the look, dock and terminal UI alike (T7917) ([3eaf704](https://github.com/teamrig/ui/commit/3eaf70441eb673eaf0ede93a07a61f0ed49de35c))
* **replies:** draw the replies from the published file as soon as it moves (T7917) ([cd470de](https://github.com/teamrig/ui/commit/cd470de576167aef8513c7510cb631d79f665594))


### Bug Fixes

* **cli:** a refused press shows the reason teamrig gave (T8122) ([5a6aa31](https://github.com/teamrig/ui/commit/5a6aa31dc4c0bc56ad987fbd022640321326e2de))
* **document-source:** an inbox taken from its file makes its session the asker (T7917) ([586d1fe](https://github.com/teamrig/ui/commit/586d1fe36be803eaf48bcbc886288b2dd4f2c611))
* **document-source:** ask who the tab is in the poll that sees its mark move ([47673b2](https://github.com/teamrig/ui/commit/47673b2baa6d03fb841048b5520047c9b5bbdb10))
* **document-source:** read a published document again when it was built later (T6145) ([6d337ec](https://github.com/teamrig/ui/commit/6d337ec9affeeb9c00c2fc7a5b27edd2e113b890))
* **log:** title conversations by work older than the snapshot's event window (T4081) ([c561f42](https://github.com/teamrig/ui/commit/c561f42c288f3d95e23ff526ba79ac8934f13b73))
* **marketplace:** plugins are fetched from teamrig/ui, the repository's new name (T6212) ([5ceb9c4](https://github.com/teamrig/ui/commit/5ceb9c422af5d4bb2250ffacc5652856c7727287))
* **spawn-feed:** a tab replaces a dead publisher without waiting for its index to go stale (T7917) ([528a650](https://github.com/teamrig/ui/commit/528a650b2ad36339df73377b31f352cb40d1bdfa))
* **ui:** the pane's status check takes a need served with null (T6183) ([fed4ae6](https://github.com/teamrig/ui/commit/fed4ae6c17238743d1503ae276eae7c87d356e27))
* **ui:** the Teams tab says whether each session's tab runs or is closed (T8350) ([aea823b](https://github.com/teamrig/ui/commit/aea823bfe1a4f2a71ff8f21b15c2287227ccd110))

## [0.91.0](https://github.com/teamrig/ui/compare/teamrig-ui-v0.90.0...teamrig-ui-v0.91.0) (2026-12-25)


### Features

* **pane:** a press on the Overview tab's window line picks it, and the leaders' approvals open from their folded row (T5682) ([09a1851](https://github.com/teamrig/ui/commit/09a18519eae94c0989ef46eb571a3decaec19c25))
* **pane:** an Overview source reads the decisions while its tab shows, cut to since the meeting, 24 h or 7 d (T5682) ([8db3289](https://github.com/teamrig/ui/commit/8db32894a23962653327ffdcec9d72241efe646f))
* **pane:** an Overview tab, first in the switch on z, lists the owner's decisions and the leaders' calls in the window (T5682) ([a7e9d75](https://github.com/teamrig/ui/commit/a7e9d7576d75094c6152be4a9bbea44a4cdc1571))
* **pane:** read teamrig's decisions document into the rows an Overview view draws (T5682) ([7057ad5](https://github.com/teamrig/ui/commit/7057ad541b6d61899935837a03e2e6b4528bddf1))
* **scripts:** the core sync also copies teamrig's last-typed record format, a second read entry beside the register read (T5126) ([24c279d](https://github.com/teamrig/ui/commit/24c279dcc2b158194fa2019e65c107b0e27c15da))
* **teams:** the Teams tab names a config role the pane has no words for by its key (T6941) ([d30de03](https://github.com/teamrig/ui/commit/d30de0379bd23e122ad0b5076e00f0e33d6ae592))


### Bug Fixes

* **ci:** pre-push leaves the plugin tests to CI (T7604) ([b6af87d](https://github.com/teamrig/ui/commit/b6af87db5260a88ed5c6dbffb2a8c5ed870a0cb6))
* **config-document:** read the ranking settings under priorities, and under focus from an older teamrig ([369dde0](https://github.com/teamrig/ui/commit/369dde0f07d087a1686853e0166d24136e638819))
* **document-source:** bind a tab whose session is recorded after the first read ([0d737c7](https://github.com/teamrig/ui/commit/0d737c747dba67ff68144c565f2f6b9beb7a973b))
* **pane:** the guide skill's description stays at 30 words with Overview named (T5682) ([5727592](https://github.com/teamrig/ui/commit/57275927f62564acd2b0212739f44041cf31112b))
* **source:** a segment over 4 MiB names a problem instead of failing every poll (T6654) ([074c87e](https://github.com/teamrig/ui/commit/074c87e15be1fb61aebe862ea63832656dcd6544))
* **source:** say a problem two parts share once ([77adc3c](https://github.com/teamrig/ui/commit/77adc3c4252fbfeae1934a8b4b2d01430337081e))

## [0.90.0](https://github.com/teamrig/teamrig-pane/compare/teamrig-ui-v0.89.0...teamrig-ui-v0.90.0) (2026-12-05)


### ⚠ BREAKING CHANGES

* rename the plugin teamrig-pane to teamrig-ui (T2780)

### Features

* **hooks:** the teamrig-pane copy stands down when teamrig-ui is loaded (T2780) ([5ab0a69](https://github.com/teamrig/teamrig-pane/commit/5ab0a691a062f9da4d0f37726941de3df0919bc1))
* **pane:** a Replies tab lists the replies the team owes, the session's own or the lead's whole team (T5800) ([07f8c70](https://github.com/teamrig/teamrig-pane/commit/07f8c707097c0835992cc00f92ce49b19463c273))
* **pane:** a Scope row on the Replies tab picks the session's own replies or the team's (T5800) ([a96842b](https://github.com/teamrig/teamrig-pane/commit/a96842b4190994d3c6fe04b710c1196725884c12))
* **pane:** read teamrig's replies document into the rows a Replies view draws (T5800) ([039397c](https://github.com/teamrig/teamrig-pane/commit/039397c017066bcd62efa4d969ad886958900929))
* **pane:** the Replies tab's source reads the replies owed while the tab shows (T5800) ([236e9d4](https://github.com/teamrig/teamrig-pane/commit/236e9d455a0c8133ecafa36020827af016575db6))
* **release:** a rename probe proves an old teamrig-pane install updates onto the copy beside teamrig-ui (T2780) ([1868864](https://github.com/teamrig/teamrig-pane/commit/18688643526b0651e26b38a0b31f542bc31ff284))
* **release:** a tool writes the teamrig-pane copy of the plugin (T2780) ([230bc2b](https://github.com/teamrig/teamrig-pane/commit/230bc2b2c9d9888b24de332bc987dadeacf3295a))
* the marketplace lists teamrig-pane from its copy beside teamrig-ui (T2780) ([5783df5](https://github.com/teamrig/teamrig-pane/commit/5783df5eef50ba8755f374f2d689c63f23d4d87f))
* **ui:** teamrig ui reads the register on teamrig's event stream, as the dock does (T5066) ([58eec66](https://github.com/teamrig/teamrig-pane/commit/58eec666356116e8eb5ca67c775b4156a128bd5a))
* **ui:** the UI's processes follow a program as a spawn stream (T5066) ([06e1e61](https://github.com/teamrig/teamrig-pane/commit/06e1e61292d9eafd45e51385b1a535b52b0bb3df))


### Bug Fixes

* **config:** read each team config with the person's home folder for its ~/ paths (T6105) ([467aa94](https://github.com/teamrig/teamrig-pane/commit/467aa94d5f9b7fa24812fb468e561af911a2c738))
* **githooks:** commit-msg stamps each commit with the program, model and effort that made it (T6120) ([04cb4db](https://github.com/teamrig/teamrig-pane/commit/04cb4dbc4febef7f1f545421a2960bbff33c8e63))
* **marketplace:** keep the catalog named teamrig-pane, so a fresh add installs as the docs say (T2780) ([029fc4f](https://github.com/teamrig/teamrig-pane/commit/029fc4f583effbb13f601b1052098f8f1146f305))
* **plan:** give core's wait context an empty away set, as the plan document names no away ids (T6105) ([e81434d](https://github.com/teamrig/teamrig-pane/commit/e81434d8fc9027be567dcac05a2ae88a0b1ba6ad))
* **scripts:** the core sync reads no dynamic import into comments or string text (T6105) ([1453ea6](https://github.com/teamrig/teamrig-pane/commit/1453ea6e841bef258a2631fe3fe014cb8f379737))
* **source:** name a snapshot the read skipped apart from the log's lines, as teamrig does (T6105) ([7dc65f8](https://github.com/teamrig/teamrig-pane/commit/7dc65f8b4b65a2959df98be96bf34b372820530e))


### Code Refactoring

* rename the plugin teamrig-pane to teamrig-ui (T2780) ([8389819](https://github.com/teamrig/teamrig-pane/commit/838981913c2d498b421ed9d2f9cdb4e47fa152d7))

## [0.89.0](https://github.com/teamrig/teamrig-pane/compare/teamrig-pane-v0.88.0...teamrig-pane-v0.89.0) (2026-12-01)


### Features

* **teams:** optional flag and text-list readers for fields an older teamrig lacks (T4063) ([2d1ad95](https://github.com/teamrig/teamrig-pane/commit/2d1ad9571d279dad18708a8469591a88e87373c8))
* **teams:** the Teams tab draws each session's service roles and the GitHub watcher (T4063) ([3b6e811](https://github.com/teamrig/teamrig-pane/commit/3b6e8113fa103823d0600331888b2de15e67ee1a))


### Bug Fixes

* **ui:** the UI takes the team's published documents in place of a read each 60 s (T5837) ([2b2b8fd](https://github.com/teamrig/teamrig-pane/commit/2b2b8fd6fc733ba96f53a2507ced769d76e61059))

## [0.88.0](https://github.com/teamrig/teamrig-pane/compare/teamrig-pane-v0.87.0...teamrig-pane-v0.88.0) (2026-11-29)


### Features

* **pane:** a document source given days asks a teamrig of tasks 1.12 for only those finished tasks (T5838) ([1121e91](https://github.com/teamrig/teamrig-pane/commit/1121e91dd1f0b7e9bed9ecf066f9736664a6d78e))
* **pane:** a read can ask tasks for the finished tasks of the last n days (T5838) ([0e0f9ce](https://github.com/teamrig/teamrig-pane/commit/0e0f9cef17114608c1aaa96b73d84b8883a4725d))
* **pane:** a stream handed over follows again on each tick, no restart wait (T5655) ([51a960f](https://github.com/teamrig/teamrig-pane/commit/51a960ffd46b13067b585d7de74f8a68d840f2ed))
* **pane:** one tab per team publishes the documents, the others hand over to it (T5655) ([a937af5](https://github.com/teamrig/teamrig-pane/commit/a937af5a64b272e582637b315d6e10a1621172a9))
* **pane:** read the team's documents a publisher wrote, with its index (T5655) ([f4f082b](https://github.com/teamrig/teamrig-pane/commit/f4f082bc40889a435d9a40c9592d8555a5f76135))
* **pane:** take moved documents from a live publisher's files instead of a read each (T5655) ([49337c3](https://github.com/teamrig/teamrig-pane/commit/49337c300982e72c70507be07430792fa35990ca))


### Performance Improvements

* **pane:** teamrig ui reads finished tasks only within the days it draws them (T5838) ([b936b45](https://github.com/teamrig/teamrig-pane/commit/b936b450ef69132d63fad40bf3388f0898eb31e4))

## [0.87.0](https://github.com/teamrig/teamrig-pane/compare/teamrig-pane-v0.86.0...teamrig-pane-v0.87.0) (2026-11-28)


### Features

* **pane:** a CLI holder that finds the teamrig CLI again on refind (T5859) ([4bdf88c](https://github.com/teamrig/teamrig-pane/commit/4bdf88c1c3808039c9b99ca87911d54ce408f5ca))


### Bug Fixes

* **pane:** a follow after an update's end runs the newly installed teamrig CLI (T5859) ([18abe84](https://github.com/teamrig/teamrig-pane/commit/18abe84163fa29114df3e9b3cbd4ce7592a70779))

## [0.86.0](https://github.com/teamrig/teamrig-pane/compare/teamrig-pane-v0.85.0...teamrig-pane-v0.86.0) (2026-11-26)


### Features

* **pane:** read tasks a page at a time when one run is cut (T5464) ([b35fe92](https://github.com/teamrig/teamrig-pane/commit/b35fe9204ac4736bc79588b02fce6059c3791f28))
* **ui-dev:** npm run ui:dev builds this checkout's UI and runs it in the caller's folder (T5129) ([2cd2bf9](https://github.com/teamrig/teamrig-pane/commit/2cd2bf9e8af7be471ba172452f772356840b84d4))
* **ui:** the dedicated UI underlines the stop under the pointer, as the dock shows a hover (T5257) ([b0eba11](https://github.com/teamrig/teamrig-pane/commit/b0eba118853e46d3e7d3e1d9d52baf54fb159de8))
* **ui:** y copies the ring's stop to the clipboard through OSC 52 (T5257) ([fa37da5](https://github.com/teamrig/teamrig-pane/commit/fa37da517d5d69cf49e5d39025c3852d44f45641))


### Bug Fixes

* **ui:** the UI ends with 1 once its input ends, so no key can reach it (T5756) ([650c6e8](https://github.com/teamrig/teamrig-pane/commit/650c6e8dcc2f9333b61a7a44cce9c874a0bf3a00))


### Performance Improvements

* **pane:** with a live stream serving every document, read only on a mark, a moved area, the plan's clock or every 10 min (T5655) ([ba71889](https://github.com/teamrig/teamrig-pane/commit/ba718890a9222c54be305ebc04cac201b106c7b7))

## [0.85.0](https://github.com/teamrig/teamrig-pane/compare/teamrig-pane-v0.84.0...teamrig-pane-v0.85.0) (2026-11-26)


### Features

* **steps:** read the steps teamrig needs its person to take, from interface 1.9 (T5015) ([dd5ddec](https://github.com/teamrig/teamrig-pane/commit/dd5ddec60c3c2b20732219618c8a1d7145d03d9d))
* **steps:** the band above the prompt offers the first step, a press types its command as a draft (T5015) ([e20ef8d](https://github.com/teamrig/teamrig-pane/commit/e20ef8d852a92a7214d8915effc5f47ca82a44cf))
* **steps:** the notice's rows and the line a fill of its command ends in (T5015) ([ba7b4ba](https://github.com/teamrig/teamrig-pane/commit/ba7b4ba39ff5f2cffb1cdce7caaead549e92afd9))
* **steps:** the snapshot holds the pending steps, read with the register's documents (T5015) ([45d50d3](https://github.com/teamrig/teamrig-pane/commit/45d50d3e0cc91a72acd006ba84faae716f49ddaa))


### Bug Fixes

* **pane:** the tab's session is unknown, not untied, when the read failed (T5464) ([bdd46c9](https://github.com/teamrig/teamrig-pane/commit/bdd46c902ae79c3851ba0898181118d466988f3e))
* **steps:** a press whose prompt fill fails toasts the command to type, never throws (T5649) ([09828db](https://github.com/teamrig/teamrig-pane/commit/09828dbcf7639ea956410626561c54d3eda92a83))

## [0.84.0](https://github.com/teamrig/teamrig-pane/compare/teamrig-pane-v0.83.1...teamrig-pane-v0.84.0) (2026-11-24)


### Features

* **release:** the marketplace installs the pane from the release branch (T4363) ([4bababb](https://github.com/teamrig/teamrig-pane/commit/4bababb0952103f42c07f84c50a5f2a654e6c548))


### Bug Fixes

* **ci:** the local gate and the ui archive find tsc as Node finds a package, so a worktree without node_modules runs ([bb31193](https://github.com/teamrig/teamrig-pane/commit/bb31193be75d2a494f5cd5ea47000464935f60b6))

## [0.83.1](https://github.com/teamrig/teamrig-pane/compare/teamrig-pane-v0.83.0...teamrig-pane-v0.83.1) (2026-11-23)


### Bug Fixes

* **ui:** read each team as itself, and follow the person across every team unless --team pins one (T5256) ([1f3241e](https://github.com/teamrig/teamrig-pane/commit/1f3241e49509dd6175d9cfd6503d7aaed9c1ec84))

## [0.83.0](https://github.com/teamrig/teamrig-pane/compare/teamrig-pane-v0.82.0...teamrig-pane-v0.83.0) (2026-11-23)


### Features

* **pane:** a refresher reads each view when the event stream marks it stale (T4760) ([e718b75](https://github.com/teamrig/teamrig-pane/commit/e718b75029623cf7f6949f70e3767075972ecd57))
* **pane:** a refresher view that also draws from the team's files keeps its tick while the stream is live (T4760) ([2450796](https://github.com/teamrig/teamrig-pane/commit/2450796686fd94d4ebd7f526314f150a28eeaf10))
* **pane:** read teamrig's event frames from a stream cut anywhere (T4760) ([9054e0e](https://github.com/teamrig/teamrig-pane/commit/9054e0ef24cfc159247c1aa83b70808824fe1297))
* **pane:** the dock follows teamrig's event stream through the engine's spawn (T4760) ([19be83f](https://github.com/teamrig/teamrig-pane/commit/19be83f0317c5a22b95ce26c61414738787e2edf))
* **pane:** the dock's follower leaves the inbox out while no session is asked as (T4760) ([496458d](https://github.com/teamrig/teamrig-pane/commit/496458d2d3faf0785672ad2e90b928d67932a5f1))
* **pane:** the document source tells the revision it holds of each document and who it last asked as (T4760) ([f241d35](https://github.com/teamrig/teamrig-pane/commit/f241d355bca25fa8ab3aa0b6d9bbf39265b05504))
* **pane:** the refresher follows again at once when the stream's words change (T4760) ([39f931b](https://github.com/teamrig/teamrig-pane/commit/39f931b37ce62a5e6abeab01c36ba8d6841eaa5c))
* **pane:** the register is a refresher subject that follows the stream again when the source asks as another (T4760) ([cbee941](https://github.com/teamrig/teamrig-pane/commit/cbee9417680a1446cb21c9b9004d55f03b9eb977))
* **pane:** the register reads when the event stream marks its documents, its own poll gone (T4760) ([cf3fca7](https://github.com/teamrig/teamrig-pane/commit/cf3fca7fd79226fd76dc517b92b12a45ec0be390))
* **release:** a publish tool fast-forwards the release branch to a released commit and tags it v&lt;version&gt; (T4363) ([c0754fd](https://github.com/teamrig/teamrig-pane/commit/c0754fd5ec7aaf76c12bb2e1daf5a762ee2a053d))


### Bug Fixes

* **golden:** the golden capture leaves teamrig's spec helpers under src/testing/ out of its copy (T5214) ([6f9c561](https://github.com/teamrig/teamrig-pane/commit/6f9c56110f2b6f9cb55153644e8381a922c053c3))
* **pane:** a pin while the register reads draws at the end of that read (T4760) ([4091006](https://github.com/teamrig/teamrig-pane/commit/40910065634b121d86dc6322fb1f74891a1f1c41))
* **pane:** a spawn that throws at once ends the event feed as unavailable (T5189) ([cfa8597](https://github.com/teamrig/teamrig-pane/commit/cfa859720873a29c274cc2fff781e1cc57e0eb14))
* **pane:** the spawn port asks only for next and return, so the spec's child is a plain object (T4760) ([4fd72a2](https://github.com/teamrig/teamrig-pane/commit/4fd72a2231b8b6bd9c978cd915a41b328daed482))
* **ui:** the UI's team reads at the refresher's tick, as the dock's register does (T4760) ([e077e85](https://github.com/teamrig/teamrig-pane/commit/e077e851ff30db5c78f3d23989e7a2c2ae10d575))

## [0.82.0](https://github.com/teamrig/teamrig-pane/compare/teamrig-pane-v0.81.0...teamrig-pane-v0.82.0) (2026-11-22)


### Features

* **ui:** the UI follows the session the person last typed in (T5101) ([3ea3825](https://github.com/teamrig/teamrig-pane/commit/3ea38251f67952cddc86a06d7e32355851aaff15))

## [0.81.0](https://github.com/teamrig/teamrig-pane/compare/teamrig-pane-v0.80.0...teamrig-pane-v0.81.0) (2026-11-22)


### Features

* **pane:** a read can narrow its documents to a team above, one owner and a stats range (T4759) ([c89565f](https://github.com/teamrig/teamrig-pane/commit/c89565faf7081ea6cecaa5ecec694581381c15c8))
* **pane:** the Stats scope row offers the pane's team and the teams above it, never the whole tree (T4759) ([4541234](https://github.com/teamrig/teamrig-pane/commit/45412346ae57ab97e31091241e5e163c00afa58f))
* **pane:** the Stats tab reads teamrig's stats document in one run, and no register, goals or team file (T4759) ([5ce61fa](https://github.com/teamrig/teamrig-pane/commit/5ce61fa762d161def9546652e00e1a215954f25c))
* **pane:** the Stats tab's numbers read from teamrig's stats document (T4759) ([9d29bf3](https://github.com/teamrig/teamrig-pane/commit/9d29bf3329948241cdf200ed2576099efeee33c1))
* **ui:** the dedicated UI finds the teamrig CLI on the PATH first, Claude Code's plugin list after (T5046) ([65ba5ea](https://github.com/teamrig/teamrig-pane/commit/65ba5ea4df27049da7f0d6063f0b75afd5478357)), closes [#214](https://github.com/teamrig/teamrig-pane/issues/214)

## [0.80.0](https://github.com/teamrig/teamrig-pane/compare/teamrig-pane-v0.79.0...teamrig-pane-v0.80.0) (2026-11-22)


### Features

* **ui:** the dedicated UI reads its team's register through teamrig read (T4761) ([74dc75d](https://github.com/teamrig/teamrig-pane/commit/74dc75d978cfdc502351fc8d2d1cf75999199472))


### Bug Fixes

* **ui:** every writer of the UI's store redraws it (T4761) ([b38d17a](https://github.com/teamrig/teamrig-pane/commit/b38d17ab65ae3f71593bba8e07617a588057a8d5))

## [0.79.0](https://github.com/teamrig/teamrig-pane/compare/teamrig-pane-v0.78.0...teamrig-pane-v0.79.0) (2026-11-22)


### ⚠ BREAKING CHANGES

* **pane:** the tree no longer reads team folders, except the week files behind the week bar (numbers only), now read by team-weeks.ts. The card's Handover row is gone: the document serves no handover. A peer team's card has no Launch row, and a hired peer no Scope or Reason. The tab says reading until the first sessions document arrives.
* **pane:** the pane needs a teamrig that serves `read` (interface 1.0); it no longer draws tasks, inbox or sessions from the files alone.
* **places:** TEAMRIG_PANE_TASKS_DIR and TEAMRIG_PANE_INBOX_DIR and the settings keys tasksDir and inboxDir are gone. Set the project up as a teamrig team (.teamrig.json or TEAMRIG_TEAM); a settings file still holding one of the keys is a WARN naming it.

### Features

* **pane:** a reader for teamrig's plan document, known by name (T4759) ([8f15d24](https://github.com/teamrig/teamrig-pane/commit/8f15d24791409865455000b4bc0f8130b060856e))
* **pane:** a task row holds the tracker item its ref names and whether a tracker brought it in (T4742) ([8fe87c6](https://github.com/teamrig/teamrig-pane/commit/8fe87c6395db6da2cb4625ecbda1d381fcc46557))
* **pane:** a task's card links and words its origin from the tracker item teamrig served (T4742) ([fc4ce75](https://github.com/teamrig/teamrig-pane/commit/fc4ce7570dc90c03e031fea5457c3d0c762f107b))
* **pane:** a task's card says its description was cut, from teamrig's served mark (T4759) ([fc36504](https://github.com/teamrig/teamrig-pane/commit/fc3650493cd945f86a1e0229f9c1a949a5f30dcc))
* **pane:** each read asks for the plan document, and a teamrig that lacks it still draws the rest (T4759) ([af3020d](https://github.com/teamrig/teamrig-pane/commit/af3020da3c2127a7c6dbe2a5e2e8e43be7fd60ea))
* **pane:** the not-set-up view lists the teams teamrig serves, not the kit home's folders (T4759) ([45572d2](https://github.com/teamrig/teamrig-pane/commit/45572d2a3e382db57e87afec80583ff226ea191e))
* **pane:** the owner cards are drawn from teamrig's plan document (T4759) ([d9476b7](https://github.com/teamrig/teamrig-pane/commit/d9476b7b8aadcebb5aa1e433ffc39279c0dc8d6c))
* **pane:** the pane draws its tasks, inbox and sessions from teamrig read (T4742) ([3ed6f5d](https://github.com/teamrig/teamrig-pane/commit/3ed6f5d6557bc8aeab248ce6255340d5aea7036a))
* **pane:** the plan reader reads each session's cards on the owner (T4759) ([1764f4e](https://github.com/teamrig/teamrig-pane/commit/1764f4e7edd5b965f6a57867ef5381e43d653a22))
* **pane:** the snapshot carries teamrig's plan, and a moved rank or needed task reads it again (T4759) ([441c5c0](https://github.com/teamrig/teamrig-pane/commit/441c5c0a182906706e301dcc02058f932f6f4868))
* **pane:** the task list, meta line and card read teamrig's plan, not a tree the pane folds (T4759) ([289c8a9](https://github.com/teamrig/teamrig-pane/commit/289c8a9718b4ede0ee190e47688a27f9b9cf6c0a))
* **pane:** the Teams tree is drawn from teamrig's sessions document (T4742) ([7bb8412](https://github.com/teamrig/teamrig-pane/commit/7bb84128795a2feb42d31597fa12a7b26a7d50f9))
* **places:** the register is always the team's; the folder settings go (T4742) ([e7959c8](https://github.com/teamrig/teamrig-pane/commit/e7959c867a528d0c78a10e8f6254b4800ca9d1db))
* **read:** a document record's fields read by name (T4742) ([8de5b22](https://github.com/teamrig/teamrig-pane/commit/8de5b221e01dde88844491ea95355f29cba00f3d))
* **read:** a document record's list of numbers, whole or noted (T4742) ([105f75d](https://github.com/teamrig/teamrig-pane/commit/105f75d43e00f058fad9f7cab8cd0217bb447db6))
* **read:** a document record's optional moment read as milliseconds (T4742) ([a70ab8b](https://github.com/teamrig/teamrig-pane/commit/a70ab8b6fda7926d757aacbfbc7331f3dd0edd74))
* **read:** a document record's required moment read as milliseconds (T4742) ([fc6f450](https://github.com/teamrig/teamrig-pane/commit/fc6f45067fbabbdf910407821c50abaee07626a9))
* **read:** a read names who asks: the session drawn and the conversation (T4742) ([8ddb03b](https://github.com/teamrig/teamrig-pane/commit/8ddb03b5cf1479028bedcdb3def38b878825b8ee))
* **read:** a served text as the pane may draw it (T4742) ([0e74d9d](https://github.com/teamrig/teamrig-pane/commit/0e74d9d33b9c3895f5e4e32cc9fc5e5841da8cbd))
* **read:** a team's leads, names and session lookup from the sessions document (T4742) ([83d535d](https://github.com/teamrig/teamrig-pane/commit/83d535d364897c58e1d4164c90629f21decb059e))
* **read:** every text a document serves is cleaned of control and direction characters (T4742) ([0f92684](https://github.com/teamrig/teamrig-pane/commit/0f9268430745b0205364a2e31dfd266dad80ca35))
* **read:** one teamrig read run for a poll's documents (T4742) ([c4a0145](https://github.com/teamrig/teamrig-pane/commit/c4a01453e0d2da6ff28423f8b5546f710bd7b8fe))
* **read:** the envelope of a teamrig read document (T4742) ([53f81ea](https://github.com/teamrig/teamrig-pane/commit/53f81ea656dff95f51e1d8e02ca4f96d1dde0cb2))
* **read:** the Inbox view's lines from the inbox document (T4742) ([a4c63ea](https://github.com/teamrig/teamrig-pane/commit/a4c63eafb478d353a339b23814875091f4604e03))
* **read:** the pane's task rows from the tasks document (T4742) ([b886456](https://github.com/teamrig/teamrig-pane/commit/b886456c2c098eb70cd551371ebdcd97c43831e2))
* **read:** the snapshot from the read documents over the file fold (T4742) ([0d5358c](https://github.com/teamrig/teamrig-pane/commit/0d5358c15ee40aec394b2c017020299bb48ab898))
* **read:** the team's settings from the config document (T4742) ([e4328fc](https://github.com/teamrig/teamrig-pane/commit/e4328fc2bb1cebcdacc4bcfa78448cbc4e8c691e))
* **read:** the Teams view's teams and sessions from the sessions document (T4742) ([8886a7e](https://github.com/teamrig/teamrig-pane/commit/8886a7ee5e2192b1b66e216d449668b7b22e5a88))


### Bug Fixes

* **pane:** a plan's time move reads the moment or null teamrig serves, never a stored text (T4759) ([4f50a4f](https://github.com/teamrig/teamrig-pane/commit/4f50a4fd8c528dec49b66eb3786d700fd906e850))
* **pane:** a team whose config names no lead has no lead, never its first session (T4742) ([e7b24fc](https://github.com/teamrig/teamrig-pane/commit/e7b24fcdc0686eda4b5d7ec7ed2cbbe499c52224))
* **read:** a row from the tasks document carries no description-cut mark (T4742) ([7332f74](https://github.com/teamrig/teamrig-pane/commit/7332f74911e2dd6ce19582395c367c5c12ccf9c7))


### Performance Improvements

* **pane:** only a move of a file a served document is built from starts a teamrig read (T4742) ([13112b3](https://github.com/teamrig/teamrig-pane/commit/13112b3d6f0addefda0ea4a2fc581a01742f417f))

## [0.78.0](https://github.com/teamrig/teamrig-pane/compare/teamrig-pane-v0.77.0...teamrig-pane-v0.78.0) (2026-11-21)


### Features

* **ui:** a frame painted from the head and the body's window (T4761) ([7ba2b19](https://github.com/teamrig/teamrig-pane/commit/7ba2b198676eb943175d0b4ed60fcb00001ad71b))
* **ui:** a front with the owner's and the sessions' acts (T4761) ([5aa4ca3](https://github.com/teamrig/teamrig-pane/commit/5aa4ca331b8cfb1ab264e6f301c3e5014ec54b4b))
* **ui:** a row laid out in a line, its stops in cells (T4761) ([243f255](https://github.com/teamrig/teamrig-pane/commit/243f2559c5b77684a1511acbb0eea6fa561f2c77))
* **ui:** a run of styled words and what a terminal reads of it (T4761) ([61b62d2](https://github.com/teamrig/teamrig-pane/commit/61b62d24d48e01ec3c67b4a0396ebeea893b1ede))
* **ui:** a slot of the body's window as rows (T4761) ([ab07802](https://github.com/teamrig/teamrig-pane/commit/ab07802d04b8a3035cb93282230e56dc91bf1327))
* **ui:** a store that tells of its writes (T4761) ([bf257be](https://github.com/teamrig/teamrig-pane/commit/bf257beec156dfde7922619babcad4f61f2393c6))
* **ui:** a terminal's input read as keys, clicks and the wheel (T4761) ([65223db](https://github.com/teamrig/teamrig-pane/commit/65223dba683e53d47fd74eea32056ca2fa870f61))
* **ui:** asks for a drawing coalesced into one (T4761) ([07bb510](https://github.com/teamrig/teamrig-pane/commit/07bb51000fd64fdd590db0cf1d9add506cb842e2))
* **ui:** the entry node runs, on the process's own terminal (T4761) ([13db662](https://github.com/teamrig/teamrig-pane/commit/13db6621c90fb372e0d3db8f21fa005b6b3fb799))
* **ui:** the focus ring read from a painted frame (T4761) ([2dda7f1](https://github.com/teamrig/teamrig-pane/commit/2dda7f1b8e7dbfb8d36b6f98fbd4cf037911139d))
* **ui:** the head as rows, its presses stops under the dock's keys (T4761) ([3a6e5d3](https://github.com/teamrig/teamrig-pane/commit/3a6e5d370950e522e075f654a95aec68716eb83f))
* **ui:** the loop that draws the screen and answers keys (T4761) ([f034494](https://github.com/teamrig/teamrig-pane/commit/f034494972141357ae87bbecff40cd0e33e291df))
* **ui:** the Note field a ring key names (T4761) ([f4c943a](https://github.com/teamrig/teamrig-pane/commit/f4c943a28be4d0faec8280888e9fd830a2a475e9))
* **ui:** the program over a process's streams, with its exit codes (T4761) ([3596a50](https://github.com/teamrig/teamrig-pane/commit/3596a50e302739db8e3c2e9b66c9740bc2d01f2e))
* **ui:** the program tells its holder when it ends (T4761) ([2077e3c](https://github.com/teamrig/teamrig-pane/commit/2077e3c8c9e2a8d897a574c392db939e0921c3ec))
* **ui:** the programs the UI runs, stopped as it ends (T4761) ([231643f](https://github.com/teamrig/teamrig-pane/commit/231643fda8b0e772499c14920b784e3c6b16f017))
* **ui:** the terminal behind a port, taken and given back whole (T4761) ([5a2d0d4](https://github.com/teamrig/teamrig-pane/commit/5a2d0d4ac4679051ba60b8dde12b52f5679230a8))


### Bug Fixes

* **ui:** the program defers by a zero timer, which every runner has (T4761) ([8938747](https://github.com/teamrig/teamrig-pane/commit/893874790b19f52129a60d3a27ee8829349af1a3))

## [0.77.0](https://github.com/teamrig/teamrig-pane/compare/teamrig-pane-v0.76.0...teamrig-pane-v0.77.0) (2026-11-20)


### Features

* **card:** a task whose description the snapshot left out says its length and that teamrig show prints it (T4784) ([0f0d569](https://github.com/teamrig/teamrig-pane/commit/0f0d5692c07ba37cafc57011f15b9e4fcf56d393))

## [0.76.0](https://github.com/teamrig/teamrig-pane/compare/teamrig-pane-v0.75.1...teamrig-pane-v0.76.0) (2026-11-20)


### Features

* **ci:** a commit subject gate holds every commit to &lt;type&gt;(&lt;area&gt;): &lt;what&gt; (T4363) ([a0661f5](https://github.com/teamrig/teamrig-pane/commit/a0661f5cb3b8a292177480c7f2ea0d6881b766c2))


### Bug Fixes

* **work:** a task created before a layout 5 window still marks for its owner (T4081) ([211253b](https://github.com/teamrig/teamrig-pane/commit/211253bacde60d378933ac1e37cca5eec4726f6c))
