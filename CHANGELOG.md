# Changelog

All notable changes to KUI are documented here. Versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

This file is written by [release-please](https://github.com/googleapis/release-please) from the
Conventional Commit titles on `main`; see "Releasing" in CONTRIBUTING.md rather than editing it by hand.

## [0.3.0-beta.11](https://github.com/tructn/kui/compare/v0.3.0-beta.10...v0.3.0-beta.11) (2026-12-01)


### Added

* **actions:** show debugging status when sending one message ([5f5a312](https://github.com/tructn/kui/commit/5f5a3129ab27f5b5d0abbe7bb2d845b3cc86d35f))

## [0.3.0-beta.10](https://github.com/tructn/kui/compare/v0.3.0-beta.9...v0.3.0-beta.10) (2026-11-30)


### Added

* **actions:** test tool status bar; dataviz chart area updates ([0bbc3b4](https://github.com/tructn/kui/commit/0bbc3b4b55888e40cde8a8dddbab009c80518195))
* consumer group activity, refresh store and appearance updates ([05ebd77](https://github.com/tructn/kui/commit/05ebd77692634ffdcdd1d257fe26f09e3f8acded))
* **dataviz:** chart types that fit an append-only log ([1f54d88](https://github.com/tructn/kui/commit/1f54d886ca73b1a2bcdc639c72d9d46abe0215ea))

## [0.3.0-beta.9](https://github.com/tructn/kui/compare/v0.3.0-beta.8...v0.3.0-beta.9) (2026-11-30)


### Added

* **actions:** add Test Tool section and endpoint status dot ([579faab](https://github.com/tructn/kui/commit/579faabb8fc5de5e4b09636605094ab439380f1c))

## [0.3.0-beta.8](https://github.com/tructn/kui/compare/v0.3.0-beta.7...v0.3.0-beta.8) (2026-11-30)


### Added

* **actions:** rename Start to Stream and explain it in the header ([#58](https://github.com/tructn/kui/issues/58)) ([16d18ae](https://github.com/tructn/kui/commit/16d18ae2c27bf4ef1ebfc7cdeff9622b084c9185))

## [0.3.0-beta.7](https://github.com/tructn/kui/compare/v0.3.0-beta.6...v0.3.0-beta.7) (2026-11-30)


### Added

* **actions:** find .NET handlers and start the Lambda Test Tool ([b2059cc](https://github.com/tructn/kui/commit/b2059cccc0320e16680c3cff7cbea341cb19f53a))


### Fixed

* **ui:** wrap long names inside confirm and form dialogs ([808a027](https://github.com/tructn/kui/commit/808a027e66f4dbcd6f0789ecd2c94b9756bc2eab))

## [0.3.0-beta.6](https://github.com/tructn/kui/compare/v0.3.0-beta.5...v0.3.0-beta.6) (2026-11-30)


### Added

* **actions:** debug functions only through the Lambda Test Tool ([3164534](https://github.com/tructn/kui/commit/3164534abf5349f7fa42e048736dbefc6fd108e9))

## [0.3.0-beta.5](https://github.com/tructn/kui/compare/v0.3.0-beta.4...v0.3.0-beta.5) (2026-11-30)


### Added

* **actions:** add a row menu with Delete and put function fields first ([379492c](https://github.com/tructn/kui/commit/379492ca54b567336b82ff367d8563e4af634dcc))
* **mql:** unwrap JSON that was stringified more than once ([c400bb9](https://github.com/tructn/kui/commit/c400bb9b017d6bc77cb83e5be6d5c2205063e063))
* **ui:** contain render errors to the failed part of a page ([d048f90](https://github.com/tructn/kui/commit/d048f90d9f26cad595897194e7bd233fdbcf71db))


### Fixed

* **actions:** verify the open handle before overwriting launch settings ([acf627e](https://github.com/tructn/kui/commit/acf627e70f8a8b936a2e559507e3c7cb2a49d796))
* **actions:** write launch settings while an IDE holds them open ([4d7f17a](https://github.com/tructn/kui/commit/4d7f17a14a849cc2e8cc6f5365fde7711ecb2cd8))

## [0.3.0-beta.4](https://github.com/tructn/kui/compare/v0.3.0-beta.3...v0.3.0-beta.4) (2026-11-29)


### Added

* **actions:** mark filtered columns and add a clear-all-filters button ([bbe383a](https://github.com/tructn/kui/commit/bbe383aa36249c287f1f9bfcb43147c73de9ba4d))
* add a dashboard, consumer group activity and date format setting ([8ffd7a4](https://github.com/tructn/kui/commit/8ffd7a41c1e6577eaff7529f7b1aece0c0aa1921))
* **dashboard:** show skeleton rows and a slow-cluster notice ([30b2aee](https://github.com/tructn/kui/commit/30b2aeea95c9df2ba0e7fb4c4cfe26f863f9864e))
* **dataviz:** add a Recharts palette and make it the chart default ([7ddb605](https://github.com/tructn/kui/commit/7ddb605170f60b34fd4a6a443966708c7efc6923))
* **dataviz:** refine the dataviz page and keyboard shortcuts ([66fb935](https://github.com/tructn/kui/commit/66fb93536c0a4dbf1d9e67bf2d0991d9493dfbdb))

## [0.3.0-beta.3](https://github.com/tructn/kui/compare/v0.3.0-beta.2...v0.3.0-beta.3) (2026-11-29)


### Added

* **actions:** name an unnamed Action like a Docker container ([ff2fdcc](https://github.com/tructn/kui/commit/ff2fdcc9fdf07356639ab37681ddef9abd36af41))
* **actions:** show destination logos in the Trigger lambda menu ([e335ae3](https://github.com/tructn/kui/commit/e335ae30cbbb0c5a9fe88eaa1a6dd144afb7d1ea))
* **dataviz:** add sort, drill-down, undo, export and a data table ([2bfba25](https://github.com/tructn/kui/commit/2bfba2585dc1dcc5e643632171ab624e7fc54e7e))
* **dataviz:** combine several x fields and pick a chart palette ([21214e8](https://github.com/tructn/kui/commit/21214e89eb03dde03caab435b8584a362bbb2e59))
* **generator:** run topics in parallel with a stats panel ([4dc96fb](https://github.com/tructn/kui/commit/4dc96fbac7bd8a1c44994567dfc8cce4da5a2a5e))
* **insights:** add a beta Insights page with message charts ([e3a087a](https://github.com/tructn/kui/commit/e3a087aecc54aa2bfde07b58a17c15b33ae8bd08))
* **messages:** drop the JSON tab when a payload has a tree ([5971916](https://github.com/tructn/kui/commit/597191637de05ff7e727aac6c68cc975268c2fec))
* **ui:** add code themes and a ligature preview in Appearance settings ([9416145](https://github.com/tructn/kui/commit/9416145feaa23c94bb8b74bb5754b9c73b957fd9))
* **ui:** larger row icon buttons and a pointer cursor on buttons ([6f2ea25](https://github.com/tructn/kui/commit/6f2ea2548b5263868f9b2512952f1a20b9ff9d67))
* **ui:** show fresh fake names each time masking is toggled ([dfceca7](https://github.com/tructn/kui/commit/dfceca765d7c6b07108fae36d7eb575d24085d10))
* **ui:** use Shantell Sans for the sketch font ([3a4685d](https://github.com/tructn/kui/commit/3a4685d6a34816de18d3a0945547ff9768e81048))


### Fixed

* **actions:** confirm folder trust in KUI's own dialog ([8f773fe](https://github.com/tructn/kui/commit/8f773feb5d0b3080e305cae9faecd62bccb00994))
* **generator:** keep the tally when Kafka refuses a record ([f63685f](https://github.com/tructn/kui/commit/f63685f4fd4e640ddf9e38430e25cabf37671891))
* **security:** ask before linking a function folder ([d80f7b0](https://github.com/tructn/kui/commit/d80f7b07049b172ab945962953d952007a4fb763))
* **security:** keep Set up's writes inside the function folder ([3dd7428](https://github.com/tructn/kui/commit/3dd742813f2715360b994bc28148ba01f7e5bffa))
* **security:** link only the folder the trust dialog showed ([903e01e](https://github.com/tructn/kui/commit/903e01e150ea468e133f83b2e9c0fe4ba21e24ce))
* **security:** run linked functions only against this machine ([bde66be](https://github.com/tructn/kui/commit/bde66be1ac3d52101eabbdbc053681309174b8de))

## [0.3.0-beta.2](https://github.com/tructn/kui/compare/v0.3.0-beta.1...v0.3.0-beta.2) (2026-11-29)


### Added

* **appearance:** add a UI font size, a sketch font and a softer dark ([bff318f](https://github.com/tructn/kui/commit/bff318f5e4a81c989e5fe43171ecd8a7cd435038))
* **appearance:** add UI font size, a sketch font and a softer dark mode ([e579460](https://github.com/tructn/kui/commit/e579460665a40372429feebc088d5255595f7cde))
* **generator:** pace generation and show runs in the sidebar ([57768d1](https://github.com/tructn/kui/commit/57768d1d4635aed0433c1122e5464b2da0079ddd))
* **updates:** render release notes as markdown ([d1c5e5f](https://github.com/tructn/kui/commit/d1c5e5f4def0a283e8f0b44d506e4b927a29271d))

## [0.3.0-beta.1](https://github.com/tructn/kui/compare/v0.2.0...v0.3.0-beta.1) (2026-11-28)


### chore

* release 0.3.0-beta.1 ([a25779f](https://github.com/tructn/kui/commit/a25779fe5d5dfdb41be2ca8ba9b277204d621660))


### Added

* **actions:** give each action its own page and import or export them ([15a0e45](https://github.com/tructn/kui/commit/15a0e45a3aa298e92d753029b141cc2ba125044b))
* **actions:** run Kafka messages through Lambda and HTTP handlers ([d9df18f](https://github.com/tructn/kui/commit/d9df18f5776d91b919ba89d21f00cbb868055986))
* **actions:** send single messages to actions and polish the UI ([84d8d4c](https://github.com/tructn/kui/commit/84d8d4c92d113eafd7ce7e7c51e86d7acba11e0e))
* **actions:** show the debug button first and always visible ([76c33ae](https://github.com/tructn/kui/commit/76c33ae98fddd35b90270e24e30ba705b391540a))
* **appearance:** add a glossy accent finish and Be Vietnam Pro font ([39d6e4b](https://github.com/tructn/kui/commit/39d6e4b1d2d53cda88f43ac079c9c54865471b6e))
* **brokers:** mask hidden addresses and ports with made-up values ([3f2aa4f](https://github.com/tructn/kui/commit/3f2aa4f319236edd7122b69612ddc48e5adcff07))
* **generator:** show the topic's message shapes as template chips ([d0ad1f3](https://github.com/tructn/kui/commit/d0ad1f3f43d9a0190f70f4cf553408f5274142ad))
* **messages:** put partition and start filters inside the query bar ([e5aded5](https://github.com/tructn/kui/commit/e5aded56bccdbba7cdb4c7d9254d767d2249f201))
* **messages:** show times in UTC and move filters into a popover ([bad0da1](https://github.com/tructn/kui/commit/bad0da1f4ee2832ee007958ca388e48ba91a7652))
* **privacy:** hide cluster names and bootstrap servers on screen ([#47](https://github.com/tructn/kui/issues/47)) ([af71e1b](https://github.com/tructn/kui/commit/af71e1bc4caf1d7a13dab3c0faf3c77f39853356))


### Fixed

* **deps:** update cookie and url for two RustSec advisories ([4927e45](https://github.com/tructn/kui/commit/4927e4540e54dbcf53ec5423fa50c7e09077cc33))
* **tables:** pin several columns per table and unpin them reliably ([02eb091](https://github.com/tructn/kui/commit/02eb0919d87e166612b729d8c7a1fbfffcdd4cdb))

## [0.2.0](https://github.com/tructn/kui/compare/v0.1.1...v0.2.0) (2026-11-14)


### Added

* **release:** ship installers for Intel Macs ([72837fc](https://github.com/tructn/kui/commit/72837fc903aa11186ed5066eb00e0b12389d9c14))

## [0.1.1](https://github.com/tructn/kui/compare/v0.1.0...v0.1.1) (2026-11-14)


### Fixed

* **clusters:** keep secret values out of test assertion messages ([ff6fe50](https://github.com/tructn/kui/commit/ff6fe5043aa6ab59b6bd4e21d0c3442c49bd1741))

## [0.1.0](https://github.com/tructn/kui/compare/v0.1.0-alpha.20...v0.1.0) (2026-11-13)


### chore

* graduate from alpha to stable releases ([3b8b96c](https://github.com/tructn/kui/commit/3b8b96c3368acaba5e9f20a6a2278e1589b03feb))


### Added

* **desktop:** navy and amber app icon, amber default accent ([2c8dec1](https://github.com/tructn/kui/commit/2c8dec163faaf7e9daf7a92443177a94171541af))
* **desktop:** violet and cyan Pipeline K icon, violet accent ([f93399d](https://github.com/tructn/kui/commit/f93399dfdd411f0bda3b78402687fac3fe2170e4))

## [0.1.0-alpha.20](https://github.com/tructn/kui/compare/v0.1.0-alpha.19...v0.1.0-alpha.20) (2026-11-10)


### Fixed

* **clusters:** filter advanced properties, keep secrets out of file ([708177f](https://github.com/tructn/kui/commit/708177f89234beee1b4f78fec945e50c49f495f7))
* **desktop:** stop panicking on a poisoned lock ([dd40676](https://github.com/tructn/kui/commit/dd40676f109f8a403ec8aa4d18c12683d779f60d))
* **generator:** reject template arguments that overflow ([71eb9ce](https://github.com/tructn/kui/commit/71eb9ce2e453db302344c5b766fa01241b8244eb))
* **messages:** survive hostile records, bound memory per page ([1a9ab63](https://github.com/tructn/kui/commit/1a9ab63e664b8ab41739fb4bfd1348afb2e7903f))
* **tql:** bound query nesting and evaluation cost ([7f186f1](https://github.com/tructn/kui/commit/7f186f1a4afe7512937e78ac48a9204cc89a38fc))

## [0.1.0-alpha.19](https://github.com/tructn/kui/compare/v0.1.0-alpha.18...v0.1.0-alpha.19) (2026-11-09)


### Added

* **messages:** JSON tree view for message values ([829b93e](https://github.com/tructn/kui/commit/829b93e8e13b12f80fed3b6b1ea294ca9f0ef949))
* **seed:** add nested catalog and multi-encoded webhook demo topics ([5d13b36](https://github.com/tructn/kui/commit/5d13b3637675fb1fb368b271f28b8ff74acfc91d))

## [0.1.0-alpha.18](https://github.com/tructn/kui/compare/v0.1.0-alpha.17...v0.1.0-alpha.18) (2026-11-02)


### Added

* **appearance:** pick any accent color ([6c6e91e](https://github.com/tructn/kui/commit/6c6e91ec52ec814e965a308ba46edf85be7a5ec9))

## [0.1.0-alpha.17](https://github.com/tructn/kui/compare/v0.1.0-alpha.16...v0.1.0-alpha.17) (2026-11-02)


### Added

* **messages:** query into JSON written as a string ([6c24165](https://github.com/tructn/kui/commit/6c24165dbaae0d161b3a2a33352be301e709c2e1))

## [0.1.0-alpha.16](https://github.com/tructn/kui/compare/v0.1.0-alpha.15...v0.1.0-alpha.16) (2026-11-01)


### Added

* **messages:** accept query suggestions with Tab ([8b6bebd](https://github.com/tructn/kui/commit/8b6bebda47d418336cba288e4e8be8ce60146629))
* **messages:** expandable multi-line filter editor ([e5846fe](https://github.com/tructn/kui/commit/e5846fed66b8a0443dd0d425e7f1379c77288c52))
* **messages:** filter messages with SQL-like queries ([020ef12](https://github.com/tructn/kui/commit/020ef12385ef84237d0efdf2dd2bd5a4699c9331))
* **messages:** open query suggestions only when typing or asked ([eecd526](https://github.com/tructn/kui/commit/eecd526abc2e5fb5f6bd4679beb0845f90ca19fc))


### Fixed

* **deps:** resolve security audit failures ([e3d49ab](https://github.com/tructn/kui/commit/e3d49abac45cfe677a6bb73a89f57532cec84ec9))

## [0.1.0-alpha.15](https://github.com/tructn/kui/compare/v0.1.0-alpha.14...v0.1.0-alpha.15) (2026-10-24)


### Added

* **clusters:** keep passwords in the system keychain ([eb69e54](https://github.com/tructn/kui/commit/eb69e5463c2a862d462a19e0d9096bf5caffc0ed))

## [0.1.0-alpha.14](https://github.com/tructn/kui/compare/v0.1.0-alpha.13...v0.1.0-alpha.14) (2026-10-24)


### Added

* **clusters:** add TLS certificates and OAuth sign-in ([316b776](https://github.com/tructn/kui/commit/316b7769a1f0ebca8e102e9388a8d332fc2165fb))


### Fixed

* **consumer-groups:** show groups on the KIP-848 consumer protocol ([f12bab2](https://github.com/tructn/kui/commit/f12bab267087f660c4171b504b3b360b24cca0e2))

## [0.1.0-alpha.13](https://github.com/tructn/kui/compare/v0.1.0-alpha.12...v0.1.0-alpha.13) (2026-10-23)


### Fixed

* **e2e:** make the end-to-end suite pass again ([245c573](https://github.com/tructn/kui/commit/245c57322a7cb0e277b5c6f671d19a4187c79dc5))
* **settings:** apply the editor font size outside the preview ([d7d00f5](https://github.com/tructn/kui/commit/d7d00f50c564d8d1fe383de864a2006d671e804c))

## [0.1.0-alpha.12](https://github.com/tructn/kui/compare/v0.1.0-alpha.11...v0.1.0-alpha.12) (2026-10-22)


### Added

* **settings:** add more code fonts and an accent color picker ([16c417b](https://github.com/tructn/kui/commit/16c417be17298ac3415092f449071baaf1621993))

## [0.1.0-alpha.11](https://github.com/tructn/kui/compare/v0.1.0-alpha.10...v0.1.0-alpha.11) (2026-10-22)


### Added

* **messages:** default to 25 rows per page ([3432c9b](https://github.com/tructn/kui/commit/3432c9b6ef0c6629cfe68d15a1cb61c0cb69e64d))
* **ui:** add subtle motion to pages, tables and the sidebar ([cc7fe7c](https://github.com/tructn/kui/commit/cc7fe7c4533de82aca0aec0ca4223809f44f42ec))
* **ui:** move Settings into a General sidebar group ([de84ffa](https://github.com/tructn/kui/commit/de84ffa42e626497973cd2cbf7d5385fb84980a9))


### Fixed

* **e2e:** skip install scripts in the e2e image ([d565d3d](https://github.com/tructn/kui/commit/d565d3d16c33430827005ecd73e874a4ce286583))


### Performance

* **messages:** speed up expanding all rows ([f72f602](https://github.com/tructn/kui/commit/f72f602b716120f92a0a430cb850466a12705e90))

## [0.1.0-alpha.10](https://github.com/tructn/kui/compare/v0.1.0-alpha.9...v0.1.0-alpha.10) (2026-10-22)


### Fixed

* **deps:** bump webpki crates for RustSec advisories ([#29](https://github.com/tructn/kui/issues/29)) ([b1edc38](https://github.com/tructn/kui/commit/b1edc38516defce0235fa8b20a2678269d309483))

## [0.1.0-alpha.9](https://github.com/tructn/kui/compare/v0.1.0-alpha.8...v0.1.0-alpha.9) (2026-10-22)


### Added

* export messages and reset consumer group offsets ([#27](https://github.com/tructn/kui/issues/27)) ([9e5f3f1](https://github.com/tructn/kui/commit/9e5f3f1b5eee9e373672bbee852df29ad2bd19fd))
* **messages:** expand message rows to preview key, headers and value ([#25](https://github.com/tructn/kui/issues/25)) ([fe314da](https://github.com/tructn/kui/commit/fe314da12713e8f6c9ef037d08a835e287e19773))

## [0.1.0-alpha.8](https://github.com/tructn/kui/compare/v0.1.0-alpha.7...v0.1.0-alpha.8) (2026-10-20)


### Fixed

* show screens while their data loads or fails ([#22](https://github.com/tructn/kui/issues/22)) ([d1b09ba](https://github.com/tructn/kui/commit/d1b09ba5d6fc2ba464b7d71b96c4fb8c2e01e57b))

## [0.1.0-alpha.7](https://github.com/tructn/kui/compare/v0.1.0-alpha.6...v0.1.0-alpha.7) (2026-10-20)


### Added

* **topics:** filter topics by regular expression ([#20](https://github.com/tructn/kui/issues/20)) ([5c52307](https://github.com/tructn/kui/commit/5c52307837fe2f939e1e76b274106bec70edf1b2))

## [0.1.0-alpha.6](https://github.com/tructn/kui/compare/v0.1.0-alpha.5...v0.1.0-alpha.6) (2026-10-20)


### Added

* **messages:** copy several messages to a topic at once ([#18](https://github.com/tructn/kui/issues/18)) ([2550c8c](https://github.com/tructn/kui/commit/2550c8cbd6346ce53dcae0eff1667ed84308c790))

## [0.1.0-alpha.5](https://github.com/tructn/kui/compare/v0.1.0-alpha.4...v0.1.0-alpha.5) (2026-10-19)


### Fixed

* **messages:** label the produce copy "Copy to topic" ([#16](https://github.com/tructn/kui/issues/16)) ([ae4e0be](https://github.com/tructn/kui/commit/ae4e0bee1fcd769b1a8f937da489dd77aeef852f))

## [0.1.0-alpha.4](https://github.com/tructn/kui/compare/v0.1.0-alpha.3...v0.1.0-alpha.4) (2026-10-19)


### Added

* **settings:** add a system theme that follows the OS appearance ([#14](https://github.com/tructn/kui/issues/14)) ([8cecd63](https://github.com/tructn/kui/commit/8cecd63d61c283dba3c2160c65709c5577eeb3d0))
* **topics:** copy the topic name from the topic page ([#13](https://github.com/tructn/kui/issues/13)) ([ec2b109](https://github.com/tructn/kui/commit/ec2b109a1c44fe52990b6c8740172bd3348bba3c))

## [0.1.0-alpha.3](https://github.com/tructn/kui/compare/v0.1.0-alpha.2...v0.1.0-alpha.3) (2026-10-19)


### Added

* **messages:** show payloads as JSON or Base64 only ([58293f8](https://github.com/tructn/kui/commit/58293f87e7479a3dc26e243524e641507cd184dc))


### Fixed

* **kafka:** explain connection failures instead of raw librdkafka errors ([#8](https://github.com/tructn/kui/issues/8)) ([dc8b92b](https://github.com/tructn/kui/commit/dc8b92b3ccd998e1c3582d8d84bf228d1596077c))
* **kafka:** retry metadata while the cluster connection comes up ([#6](https://github.com/tructn/kui/issues/6)) ([58293f8](https://github.com/tructn/kui/commit/58293f87e7479a3dc26e243524e641507cd184dc))
* **topics:** debounce the topic and consumer group filters ([58293f8](https://github.com/tructn/kui/commit/58293f87e7479a3dc26e243524e641507cd184dc))


### Performance

* **settings:** save settings off the main thread ([58293f8](https://github.com/tructn/kui/commit/58293f87e7479a3dc26e243524e641507cd184dc))

## [0.1.0-alpha.2](https://github.com/tructn/kui/compare/v0.1.0-alpha.1...v0.1.0-alpha.2) (2026-10-18)


### Fixed

* **settings:** simplify remember sorting and filters description ([#4](https://github.com/tructn/kui/issues/4)) ([acb76ab](https://github.com/tructn/kui/commit/acb76ab074ff6dece4b09923654b2dbd2fbaf027))

## [0.1.0-alpha.1](https://github.com/tructn/kui/releases/tag/v0.1.0-alpha.1) (2026-10-17)

First public release.
