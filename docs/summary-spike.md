# Summary spike: "what was going on in the world?"

Five hand-written test summaries, used to judge whether a per-moment summary is worth building (see the plan discussed 2026-12-03). They were written by Claude in Claude Code, without the API.

**How they were made.** For each moment, a script called `eventsInWindow` with the map's settings (`--history-window` 0.014, max 90, span share 0.35, region reserve 3, span fade 2.5). It also listed the Cliopatria polities that exist in that year. That is exactly what the map shows at that position. The summaries are based on that list. Linked names are events from the list; in the app they would be chips that hover or select the bubble. Names in *italics* are territories, which have no event ID. Facts with no link come from the model's own knowledge.

Each summary has a headline, a few short paragraphs, **threads** (cause-and-effect links between events, which are also the seed data for connection arcs on the map), and **gaps** (what's missing from our data).

---

## c. 2500 BCE · window 2820 – 2200 BCE

### The age of the pyramids, and the first empire

Egypt's [Old Kingdom](https://www.wikidata.org/wiki/Q177819) is at its height. In just over a century, its kings move from the stepped [Pyramid of Djoser](https://www.wikidata.org/wiki/Q192418), through the [Bent](https://www.wikidata.org/wiki/Q459608) and [Red](https://www.wikidata.org/wiki/Q135332) pyramids at Dahshur, to the [Great Pyramid of Giza](https://www.wikidata.org/wiki/Q37200) and the [Great Sphinx](https://www.wikidata.org/wiki/Q130958). Those monuments are evidence of a state that could feed, organise and tax tens of thousands of workers.

Mesopotamia is a patchwork of rival *Sumerian City-States* such as [Lagash](https://www.wikidata.org/wiki/Q207330), with [Ebla](https://www.wikidata.org/wiki/Q5743) as a major power in Syria. Around 2334 BCE Sargon unites them into the [Akkadian Empire](https://www.wikidata.org/wiki/Q4461035), often called the first empire. After it collapses, the [Third Dynasty of Ur](https://www.wikidata.org/wiki/Q723587) rebuilds a Sumerian state. [Elam](https://www.wikidata.org/wiki/Q128904), on the Iranian plateau, is both rival and trading partner.

These centres are already linked by long-distance trade. Sargon boasted of ships from [Dilmun](https://www.wikidata.org/wiki/Q748846) (Bahrain) and Meluhha, which is almost certainly the *Indus Valley Civilization*, where [Lothal](https://www.wikidata.org/wiki/Q9443) had a dock. The pharaoh buried in the [Pyramid of Sahure](https://www.wikidata.org/wiki/Q131820) sent one of the earliest recorded expeditions down the Red Sea to the [Land of Punt](https://www.wikidata.org/wiki/Q282350) for incense. Up the Nile, the [Kerma kingdom](https://www.wikidata.org/wiki/Q1739282) controls the route for gold and ivory.

In East Asia, later tradition dates the [Xia dynasty](https://www.wikidata.org/wiki/Q169705) and [Gojoseon](https://www.wikidata.org/wiki/Q28405) (2333 BCE) to the end of this window. Both are as much legend as recorded history.

**Threads**
- Akkadian Empire → Dilmun → Lothal: sea trade through the Persian Gulf (copper, carnelian, timber)
- Old Kingdom (Pyramid of Sahure) → Land of Punt: Red Sea expeditions
- Old Kingdom ↔ Kerma: trade and raiding along the Nile
- Akkadian Empire ↔ Elam: conquest and rivalry

**Gaps.** Nothing from Europe, although the main phase of Stonehenge dates to around 2500 BCE. (Stonehenge is in our data, but dated 3000 BCE, which is outside this window.) Nothing from the Americas, where Caral in Peru was a major centre. (Caral is in the raw Wikidata results at 2600 BCE but was dropped by the build.) Nothing from Africa beyond the Nile.

---

## 1 CE · window 148 BCE – 139 CE

### Two empires at the ends of Eurasia, and the roads between them

Rome turns from republic into empire. A century of upheaval, including the [Third Servile War](https://www.wikidata.org/wiki/Q194378), Caesar's [Gallic War](https://www.wikidata.org/wiki/Q202161) won at [Alesia](https://www.wikidata.org/wiki/Q131386), his [civil war](https://www.wikidata.org/wiki/Q1238338) and [assassination](https://www.wikidata.org/wiki/Q1025466), [Philippi](https://www.wikidata.org/wiki/Q335330) and finally [Actium](https://www.wikidata.org/wiki/Q160387), leaves Augustus as sole ruler. [Ancient Egypt](https://www.wikidata.org/wiki/Q11768) ends with him, becoming a Roman province. Rome rebuilds itself as a monument to the new order: the [Ara Pacis](https://www.wikidata.org/wiki/Q623612), the [Mausoleum of Augustus](https://www.wikidata.org/wiki/Q770847), the [Forum of Caesar](https://www.wikidata.org/wiki/Q856968). Expansion into Germany stops at the [Teutoburg Forest](https://www.wikidata.org/wiki/Q87779) in 9 CE, and the frontier settles along the Rhine and the [Limes](https://www.wikidata.org/wiki/Q707801).

At the other end of Eurasia, [Han China](https://www.wikidata.org/wiki/Q7209) is of a similar size, with roughly 50–60 million people each. Han wars against the [Xiongnu](https://www.wikidata.org/wiki/Q188836) steppe empire push China west into the Tarim Basin (*Dayuan*, [Loulan](https://www.wikidata.org/wiki/Q1057551)) and open the routes later called the Silk Road. In between, the [Parthian Empire](https://www.wikidata.org/wiki/Q1986139) beat Rome at [Carrhae](https://www.wikidata.org/wiki/Q205887) and grew rich as a middleman. From 30 CE the [Kushan Empire](https://www.wikidata.org/wiki/Q25979) holds the passes into India.

Rome's appetite for silk and pepper also goes by sea. Once Egypt is Roman, ships ride the monsoon from the Red Sea to southern India, where Roman coins turn up in the lands of the [Cholas](https://www.wikidata.org/wiki/Q151148), *Early Cheras* and *Early Pandyas*. [Aksum](https://www.wikidata.org/wiki/Q139377) rises along that route. Closer to Rome, *Judea* is a client kingdom: Herod's building works ([Western Wall](https://www.wikidata.org/wiki/Q134821), [Herodium](https://www.wikidata.org/wiki/Q913099)) end in the Roman [siege of Jerusalem](https://www.wikidata.org/wiki/Q844886) in 70 CE. In Korea the Three Kingdoms are founded: [Silla](https://www.wikidata.org/wiki/Q28456), [Goguryeo](https://www.wikidata.org/wiki/Q28370) and [Baekje](https://www.wikidata.org/wiki/Q28428).

**Threads**
- Battle of Actium → end of Ancient Egypt → Roman sea trade with southern India
- Han dynasty ↔ Xiongnu: war pushes China into Central Asia and opens the Silk Road
- Parthian Empire ↔ Roman Republic: Carrhae; Parthia as middleman between Rome and China
- Teutoburg Forest → Limes Germanicus: the Rhine becomes the frontier

**Gaps.** The Americas appear only as territories (*Teotihuacan*, *Mayan City-States*, *Zapotec Civilization*), with no events. About half of the 90 events are Roman buildings and battles.

---

## 1250 · window 1189 – 1307

### The Mongol century

In 1206 Temüjin is proclaimed Genghis Khan, and the [Mongol Empire](https://www.wikidata.org/wiki/Q12557) becomes the largest contiguous land empire in history:

- 1219: destroys the Khwarazmian Empire ([invasion](https://www.wikidata.org/wiki/Q431177))
- 1223: first clash with the Rus' at the [Kalka River](https://www.wikidata.org/wiki/Q570204)
- 1240: [Kievan Rus'](https://www.wikidata.org/wiki/Q1108445) falls and becomes part of the [Golden Horde](https://www.wikidata.org/wiki/Q79965)
- 1241: invades Poland and Hungary ([Legnica](https://www.wikidata.org/wiki/Q159512), [Mohi](https://www.wikidata.org/wiki/Q705874))
- 1243: makes the Seljuqs vassals at [Köse Dağ](https://www.wikidata.org/wiki/Q136344)
- 1258: [sacks Baghdad](https://www.wikidata.org/wiki/Q369560), ending the [Abbasid Caliphate](https://www.wikidata.org/wiki/Q12536)
- 1260: is finally stopped by the Mamluks at [Ain Jalut](https://www.wikidata.org/wiki/Q244356)

In the east, Kublai founds the [Yuan dynasty](https://www.wikidata.org/wiki/Q7313) and completes the conquest of the [Song](https://www.wikidata.org/wiki/Q7462) in 1279. The capital, [Karakorum](https://www.wikidata.org/wiki/Q62677), becomes a crossroads between China and Europe.

The ripple effects reach almost everywhere. With Baghdad gone, the centre of the Islamic world shifts to Mamluk Cairo. The Mamluks, now the defenders of Syria, go on to take [Acre](https://www.wikidata.org/wiki/Q325985) in 1291, ending the crusader states. The [Delhi Sultanate](https://www.wikidata.org/wiki/Q229411) holds off Mongol raids and takes in scholars fleeing Central Asia.

Europe's crusades turn on other targets. The [Fourth Crusade](https://www.wikidata.org/wiki/Q51656) [sacks Constantinople](https://www.wikidata.org/wiki/Q1750892) in 1204, crippling the [Byzantine Empire](https://www.wikidata.org/wiki/Q12544) and enriching [Venice](https://www.wikidata.org/wiki/Q4948). Rival [Genoa](https://www.wikidata.org/wiki/Q174306) backs the Byzantine comeback through the [Treaty of Nymphaeum](https://www.wikidata.org/wiki/Q2476810). In Iberia, [Las Navas de Tolosa](https://www.wikidata.org/wiki/Q219697) (1212) turns the [Reconquista](https://www.wikidata.org/wiki/Q79791). On the Baltic, the Northern Crusades ([Saule](https://www.wikidata.org/wiki/Q853754), [Battle of the Ice](https://www.wikidata.org/wiki/Q14689)) bring the *Teutonic Order*, [Malbork Castle](https://www.wikidata.org/wiki/Q71279) and a wave of new towns such as [Toruń](https://www.wikidata.org/wiki/Q47554), [Elbląg](https://www.wikidata.org/wiki/Q104712) and [Königsberg](https://www.wikidata.org/wiki/Q4120832). That is why so many Polish and Baltic city foundings light up on the map.

Elsewhere, Sundiata founds the [Mali Empire](https://www.wikidata.org/wiki/Q184536) around 1235. Angkor's [Khmer Empire](https://www.wikidata.org/wiki/Q201705) is near its peak. In 1257 the [Samalas eruption](https://www.wikidata.org/wiki/Q2535354) on Lombok, one of the largest of the last few thousand years, cools the global climate.

**Threads**
- Mongol Empire → Siege of Baghdad → end of the Abbasid Caliphate
- Battle of Ain Jalut → the Mamluks become the dominant power in the Levant → Siege of Acre
- Battle of the Kalka River → fall of Kievan Rus' → Golden Horde
- Fourth Crusade → Byzantine Empire weakened → Venice gains, Genoa backs the Byzantine comeback (Treaty of Nymphaeum)
- Northern Crusades → Teutonic Order → German town foundations along the Baltic

**Gaps.** The Mongol invasions of Japan (1274, 1281) are missing. Most of the 90 events are in Europe, many of them town charters. In the Americas, only Chimor and the Aztecs appear.

---

## 1500 · window 1457 – 1541

### The oceans join up

Once Granada falls ([treaty](https://www.wikidata.org/wiki/Q2467248), 1491), Iberia turns outward. The treaties of [Alcáçovas](https://www.wikidata.org/wiki/Q593355) and [Tordesillas](https://www.wikidata.org/wiki/Q180897) divide the non-European world between Spain and Portugal, and [Zaragoza](https://www.wikidata.org/wiki/Q1147471) extends the line into Asia.

- **Spain's route through the Caribbean:** [Santo Domingo](https://www.wikidata.org/wiki/Q34820), [Havana](https://www.wikidata.org/wiki/Q1563), [Panama](https://www.wikidata.org/wiki/Q3306) and [Veracruz](https://www.wikidata.org/wiki/Q173270) lead to the [fall of Tenochtitlan](https://www.wikidata.org/wiki/Q593267) in 1521. The *Inca Empire* follows: [Cusco](https://www.wikidata.org/wiki/Q5582862) is taken in 1534 and [Lima](https://www.wikidata.org/wiki/Q2868) founded in 1535.
- **Portugal's route around Africa:** [Cidade Velha](https://www.wikidata.org/wiki/Q464913) and [São Tomé](https://www.wikidata.org/wiki/Q3932) on the way out; victory at [Diu](https://www.wikidata.org/wiki/Q1628477) in 1509 gives it control of the Indian Ocean; the [Malacca Sultanate](https://www.wikidata.org/wiki/Q46652) falls in 1511. Spice money builds Lisbon's [Jerónimos Monastery](https://www.wikidata.org/wiki/Q272781).

The [Ottoman Empire](https://www.wikidata.org/wiki/Q12560) expands on every front at the same time. It defeats Safavid Persia at [Chaldiran](https://www.wikidata.org/wiki/Q745110), destroys the Mamluks ([Marj Dabiq](https://www.wikidata.org/wiki/Q971248), the [war of 1516–17](https://www.wikidata.org/wiki/Q4338038)) and takes Egypt and the Levant. It then takes [Belgrade](https://www.wikidata.org/wiki/Q535542) and [Rhodes](https://www.wikidata.org/wiki/Q767935), crushes Hungary at [Mohács](https://www.wikidata.org/wiki/Q178510) and reaches [Vienna](https://www.wikidata.org/wiki/Q207576) in 1529. Ottoman control of the eastern trade routes is often given as one reason the Iberians went looking for sea routes, though historians debate how much it mattered.

Western Europe fights over Italy. France and the Habsburgs clash in the [Italian Wars](https://www.wikidata.org/wiki/Q1355145), at [Marignano](https://www.wikidata.org/wiki/Q330) and [Pavia](https://www.wikidata.org/wiki/Q63468), until Charles V's unpaid army carries out the [Sack of Rome](https://www.wikidata.org/wiki/Q465627). England's dynastic war ends at [Bosworth](https://www.wikidata.org/wiki/Q222013). In Scandinavia, the [Stockholm Bloodbath](https://www.wikidata.org/wiki/Q846876) provokes Sweden's [war of liberation](https://www.wikidata.org/wiki/Q688308) and breaks the *Kalmar Union*.

In India, [Panipat](https://www.wikidata.org/wiki/Q605321) (1526) replaces the Delhi Sultanate with the [Mughal Empire](https://www.wikidata.org/wiki/Q33296). The [Songhai Empire](https://www.wikidata.org/wiki/Q202687) dominates West Africa ([Tomb of Askia](https://www.wikidata.org/wiki/Q503823)). Japan's [Iwami Ginzan](https://www.wikidata.org/wiki/Q174139) silver mine opens in 1527. Its silver, and soon American silver, will flow into [Ming China](https://www.wikidata.org/wiki/Q9903).

**Threads**
- Treaty of Granada → Iberian expansion overseas → Treaty of Tordesillas
- Spanish Caribbean bases → Fall of Tenochtitlan → conquest of the Inca
- Battle of Diu → fall of Malacca: Portugal controls the Indian Ocean spice trade
- Battle of Chaldiran + Ottoman–Mamluk War → Ottomans control the eastern Mediterranean
- Battle of Mohács → First Siege of Vienna
- Battle of Panipat → Mughal Empire replaces the Delhi Sultanate
- Iwami Ginzan → silver trade with Ming China

**Gaps.** The Reformation is entirely missing: Luther, 1517. Columbus's 1492 voyage is not an event in our data, only its consequences are. Nothing from sub-Saharan Africa beyond Songhai and the Portuguese coastal posts.

---

## 1914 · window 1899 – 1928

### A world of empires breaks apart

The [Italo-Turkish War](https://www.wikidata.org/wiki/Q203824) and the [Balkan Wars](https://www.wikidata.org/wiki/Q165725) strip the [Ottoman Empire](https://www.wikidata.org/wiki/Q12560) of almost everything it held in Europe and leave the Balkans unsettled. In Sarajevo on 28 June 1914, the [assassination of Archduke Franz Ferdinand](https://www.wikidata.org/wiki/Q192050) sets off [World War I](https://www.wikidata.org/wiki/Q361).

- **1914, a war of movement:** [Liège](https://www.wikidata.org/wiki/Q671594), the [Marne](https://www.wikidata.org/wiki/Q190712), [Tannenberg](https://www.wikidata.org/wiki/Q153858)
- **1916, a war of attrition:** [Verdun](https://www.wikidata.org/wiki/Q130847), the [Somme](https://www.wikidata.org/wiki/Q132568), [Jutland](https://www.wikidata.org/wiki/Q156554), the [Brusilov Offensive](https://www.wikidata.org/wiki/Q221967)
- **A global war:** Japan takes Germany's base at [Tsingtao](https://www.wikidata.org/wiki/Q706563), and navies fight off the [Falklands](https://www.wikidata.org/wiki/Q160011)

The war brings down four empires:

- **Russia:** the strain of war leads to the [February](https://www.wikidata.org/wiki/Q101534) and [October](https://www.wikidata.org/wiki/Q42976) revolutions, a separate peace at [Brest-Litovsk](https://www.wikidata.org/wiki/Q122371), the [killing of the Romanovs](https://www.wikidata.org/wiki/Q1356047) and the [Civil War](https://www.wikidata.org/wiki/Q79911). The [Soviet Union](https://www.wikidata.org/wiki/Q15180) emerges in 1922.
- **Germany:** the [German Empire](https://www.wikidata.org/wiki/Q43287) becomes the [Weimar Republic](https://www.wikidata.org/wiki/Q41304).
- **Austria–Hungary:** [Austria–Hungary](https://www.wikidata.org/wiki/Q28513) splits into new states, including [Czechoslovakia](https://www.wikidata.org/wiki/Q33946) and [Yugoslavia](https://www.wikidata.org/wiki/Q36704).
- **The Ottoman Empire:** carved up at [Sèvres](https://www.wikidata.org/wiki/Q182515).

The peace treaties ([Versailles](https://www.wikidata.org/wiki/Q8736), [Saint-Germain](https://www.wikidata.org/wiki/Q192924), [Trianon](https://www.wikidata.org/wiki/Q181902), [Neuilly](https://www.wikidata.org/wiki/Q269267)) redraw the map, and the new borders are fought over:

- the [Polish–Soviet War](https://www.wikidata.org/wiki/Q186284) and the [Battle of Warsaw](https://www.wikidata.org/wiki/Q821283)
- the [Estonian](https://www.wikidata.org/wiki/Q1127302) war of independence and the [Finnish](https://www.wikidata.org/wiki/Q211855) civil war
- the [Irish War of Independence](https://www.wikidata.org/wiki/Q208297), which ends in the [Anglo-Irish Treaty](https://www.wikidata.org/wiki/Q541191)

Beyond Europe, the old order was already cracking. China's [Xinhai Revolution](https://www.wikidata.org/wiki/Q190517) ended the [Qing dynasty](https://www.wikidata.org/wiki/Q8733) in 1911–12, and Mexico was in [revolution](https://www.wikidata.org/wiki/Q214426). The colonial empires, however, held on or grew: France took Morocco by the [Treaty of Fes](https://www.wikidata.org/wiki/Q931982), while the [British Raj](https://www.wikidata.org/wiki/Q129286) and the [Dutch East Indies](https://www.wikidata.org/wiki/Q188161) stayed in place.

**Threads**
- Balkan Wars → assassination of Franz Ferdinand → World War I
- World War I → February and October revolutions → Treaty of Brest-Litovsk
- Treaty of Brest-Litovsk → Finnish Civil War, Estonian War of Independence
- Russian Civil War → Soviet Union
- Treaty of Versailles → Weimar Republic
- Austria–Hungary breaks up → Treaty of Saint-Germain, Treaty of Trianon → Czechoslovakia, Yugoslavia

**Gaps.** The 1918 influenza pandemic is missing (we have no disease or pandemic category). So is the Armenian genocide of 1915. The Turkish War of Independence, which undid Sèvres, is in our data (1919–1923) but was cut by the 90-event cap.

---

## What this spike shows

**Does the idea work?** I think it does, and the threads are the most valuable part. "Why are there so many Polish town foundings around 1250?" and "why is the Ottoman Empire everywhere around 1520?" are questions the map raises but can't answer on its own.

**Our own data isn't enough.** The summaries rely heavily on the model's own knowledge for context and for anything missing, such as Stonehenge, the Reformation and the 1918 flu. Decide whether that's acceptable, perhaps with a visual distinction, or whether the summary should stick strictly to our events.

Checking those gaps against `data/raw/` shows they are missing for different reasons:

| Why it's missing | Examples | Fix |
|---|---|---|
| Not in the Wikidata query at all | Reformation, 1918 flu, Armenian genocide, Mongol invasions of Japan | Add event classes (pandemic, genocide, religious movement, invasion) or curate by hand |
| In the raw results, dropped by the build | Caral (2600 BCE, 47 sitelinks) | Find out which filter dropped it |
| In our data, but dated to its start | Stonehenge (3000 BCE) | Spans for sites built in phases |
| In our data, but cut by the density cap | Turkish War of Independence | The summary context could use a larger cap than the map |

**The summaries also show where the data is wrong.** Writing them surfaced these problems:

| Problem | Examples |
|---|---|
| Wrong dates | Bamyan (2800 BCE), Meroë (from 2500 BCE, far too early), Cambridge (c. 1 CE), Rock-hewn Churches of Ivanovo (13 CE; really the 12th–14th centuries), Hiroshima Peace Memorial (1915: the building, not its meaning) |
| Wrong regions | World War I → Africa, Russian Civil War → East Asia, Chinese Civil War → Southeast Asia, Ancient Egypt and Kush → Middle East, several events → "Other" |
| Long events leaking in from outside the window | Battle of the Atlantic (1939) appears at 1914, the Anglo-Spanish War (1585) at 1500, the Punic Wars at 1 CE. A span fade of 2.5 suits the map, but for a summary the context should only include events with a strength above a threshold. |
| Spans that are too broad | Persian Empire 550 BCE – 1979, Neolithic Revolution as a span |

The generator could report suspect events as a side output, which would give us a cheap data-cleaning list.

**Windows vary a lot in width.** The window covers about 620 years at 2500 BCE and about 30 years at 1914. The label must say so, and the prompt should adjust: a slow overview for deep time, a year-by-year account near the present.

**Length.** Each summary is about 350–450 words, which is probably too long for the shelf. A possible layout is the headline plus the first paragraph, with the rest and the threads behind a "more" toggle. For live updates while scrubbing, the headline alone may be enough.

**Territories need IDs.** Territories are useful context, but without IDs they can't become chips. The context should pass their `T<index>` IDs (or the Wikidata ID when one exists).

**Context size was smaller than estimated.** Each moment's context was about 11.5K characters, roughly 3K tokens, against the 6K tokens per summary estimated earlier. With instructions, a summary is about 4K tokens in. The output here is around 600–800 tokens of text before any thinking. That puts generating all 300 buckets with the Batch API at the lower end of the earlier estimate.
