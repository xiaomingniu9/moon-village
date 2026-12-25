# ImageGen 内置工具生成提示词

## public/hero.png

Create one borderless panoramic 16:9 landscape illustration, the hero background art for a premium nocturnal Chinese werewolf party game.
Fine hand-painted stylized fantasy storybook screenprint art, bold graphic cut-paper shapes with exquisite stippled texture, flowing windswept ink strokes.
Dominant very dark midnight navy indigo with misty blue violet pine forests, tiny warm golden window lights, buttery pale gold full moon.
Composition critical: left 48 percent of the canvas mostly empty very dark navy sky with a few tiny gold stars and dim tree silhouettes for type later.
On right half: iconic huge solitary shaggy dark navy wolf in side profile howling up towards the left, standing on a jagged cliff, dramatically backlit by a HUGE glowing pale warm cream full moon disk centered at 74% width 41% height behind its head.
The moon is the brightest part.
Wolf's beautifully shaped fur catches narrow gold rim lights, long flowing tail, entire body, clear natural silhouette.
Layered distant mountains, a tiny gothic village with scattered warmly glowing windows at bottom center, wisps of cloud and a few bats around the moon.
Dark pine bough framing far right edge.
Atmospheric, deep, elegant, magical, high contrast, sophisticated limited print palette.
No lettering, UI, symbols, borders or words anywhere.

## public/cards.png

One sprite atlas for a premium gothic werewolf tabletop game, portrait format 2:3 width:height.
EXACTLY SIX equal full bleed illustrations in a rigid grid of 3 columns x 2 rows.
No gaps or margins.
Each illustration is a tall portrait with a single centered striking iconic character bust and its own distinct saturated nocturnal color.
Cohesive sophisticated hand-inked art nouveau tarot illustrations with sharp flowing fur and hair, finely engraved golden details, delicate little gold stars, beautiful rim lighting, textured screen print shadows, graphic strong silhouettes.
Each head centered at 40 percent height of its cell and surrounded by a thin celestial gold halo.
Near-black lower edge in every cell.
TOP row left to right: (1) menacing charcoal werewolf with glowing orange eyes, bared teeth, behind him a deep crimson blood moon; (2) beautiful enigmatic silver haired female seer in an indigo hood with a glowing blue crystal ball held in her hands, sapphire blue background; (3) elegant dark-haired witch with a very broad pointed hat holding a glowing violet potion, amethyst violet background.
BOTTOM row left to right: (4) rugged bearded hunter with a feathered cap and crossbow in the evergreen woods, emerald background; (5) noble armored medieval guardian knight with closed steel helmet and tall shield before him, cool steel cyan background; (6) young adult friendly male villager with tousled hair in a linen shirt holding a glowing lantern before a rustic village, warm amber background.
Six scenes completely fill image edge-to-edge.
No text, card frames, writing, letters, numerals, no labels anywhere, no gutters.

## public/extra.png

Original illustrated game card sprite sheet, 1024 x 1536 pixels, portrait format 2:3, rigid 3 columns x 2 rows grid.
EXACTLY six distinct, equal, full-bleed, narrow vertical portraits.
No gaps or margins, no words or lettering anywhere.
Same visual world throughout: gothic illuminated woodcut and beautiful hand-inked fantasy tarot art, sharp engraved linework, flowing strands of fur and hair, intricate sumptuous gilt costumes with gold detailing, dark saturated colors with very fine stippled print textures, intricate starry skies with thin decorative gold celestial arch behind each head.
Powerful majestic portraits.
Each face centered around 40% height in its cell.
TOP LEFT: terrifying jet black anthropomorphic werewolf king, glowing amber eyes, enormous golden spiked crown, rich crimson and golden velvet mantle, red eclipse sky.
TOP MIDDLE: noble snow-white werewolf king wearing silver ice crown with glowing blue eyes and a silver cape, snarling wolf face, luminous sapphire sky.
TOP RIGHT: glamorous adult female enchantress with a human face, long dark flowing hair and black wolf ears, glowing ruby eyes, ruby tiara, holding a red rose, intense magenta-purple night.
BOTTOM LEFT: individual heroic young adult knight woman with short windswept golden hair and stern face, a white and golden suit of shining full plate armor and a vertical gleaming sword to the side of her face, golden sunset.
BOTTOM MIDDLE: theatrical adult male court fool with ornate red and turquoise jester hat with golden bells and a mischievous smile, teal night.
BOTTOM RIGHT: mysterious wise old male elder, long flowing white beard in jade emerald ceremonial robes with a dark hood, putting finger to lips in a shushing gesture, forest green sky.
Portraits fill the canvas edge to edge and aligned perfectly across rows.
No text, letters, numbers, banners, no captions, no card borders or gutters.

### 狼美人改版

原图的狼美人是人脸，和预言家太像，已改成戴红宝石头冠的母狼。
改动只涉及右上格，由 work/beauty-art.cjs 用同一张图里白狼王的头部重新上色合成，不是重新生成的。
原图保存在 work/extra-original.png，在 work 目录运行 `node beauty-art.cjs write` 可重新导出 extra.png 和 extra.webp。

## 12 月 25 日角色图定稿

内置 ImageGen 使用原图作参考，分别生成两张横排图集。
原来八张人物牌继续使用原图，守卫保留面罩。
四种狼整张绘制，旧版合成的狼美人所在格已不再使用。
原图和浏览器用的 WebP 均保存在 public 下。

### wolves.png 和 wolves.webp

A precision expression edit, maintaining the original artist's exact fierce vintage woodblock style.
The two supplied game atlases are the ORIGINAL ART.
Return a SINGLE WIDE LANDSCAPE 16:9 sprite strip of FOUR original WOLF portraits in ONE ROW of FOUR equal width vertical cells, touching edge to edge.
Source cell order left to right: the TOP LEFT of sheet one, then the TOP LEFT, TOP CENTER and TOP RIGHT of sheet two.
Omit all human character cells.
At horizontal 25%, 50% and 75% there is a hard switch to next illustration.
Preserve the exact same composition, same head angle and scale, fur and face shapes, sharp angular brows, heraldic jewelry, color palettes, saturated backgrounds, strongly graphic black shadows, visible coarse screenprint stipple, fine black etching hatchmarks and gold foil ornament.
The figures fill the entire narrow cells from ears to mid chest.
Keep eyes horizontally centered in each panel, at 36% of its height.
Authentically dark gothic graphic novel art.
Do not make them photoreal, airbrushed, cute, soft, symmetrical pet dogs, or shiny 3D. 
CHANGE only what is needed so these are SLIGHTLY less frightening than the supplied original.
Each wolf closes its jaws: lips completely together in one dark thin line with no teeth or fangs visible.
Give all four a controlled, quiet, intimidating stare; retain the narrow dramatic amber, ice blue or ruby irises from the original, tone down the glow slightly.
Keep the sculptural wild jagged layered fur, unusual silhouettes and proud posture.
Cell 1: original uncrowned charcoal werewolf, wild tufts between ears, enormous crimson blood moon with silhouetted ruins and tree, deep red cloak with gold embroidery and gold moon brooch. 
Cell 2: original pitch black wolf KING, tall spiked gold and ruby crown in front of the red eclipse, crimson royal robe, gold chains.
Cell 3: original white wolf KING, silver ice crown and sapphire jewels, snow-white fur, blue moon and silver mantle.
Cell 4: wolf BEAUTY.
Adult feminine dark violet wolf with a slim lupine muzzle, very elegant and cunning, ruby eyes and ruby circlet, pointed ears, crescent moon and vivid magenta night, long wavy black mane blending seamlessly with her fur and high neck wine-red and gold brocade gown, dark furred paw holding a single red rose next to her cheek.
Draw this whole figure cohesively, no pasted wolf head or bare human skin. 
Just FOUR WOLVES.
FOUR CELLS.
No text, letters or frames.

### arcana.png 和 arcana.webp

The attached game atlas is the OLD ART STYLE to follow closely for a new expansion.
Make one 4:3 landscape sprite atlas, exactly ONE ROW of THREE tightly packed individual narrow vertical card portraits, edge to edge, three EQUAL WIDTH cells separated exactly at one third and two thirds.
No second row.
No lettering.
Match the attached antique graphic novel engravings faithfully: dramatic low viewpoint, stern larger than life faces tilted upward, heroic poses, strong black contour lines, rich woodcut crosshatching, visibly grainy ink stipple, bold dark shadows with rich jewel toned flat inks, small gold foil details, fine golden halo arcs and stars behind each head, one moon and a silhouetted landscape per cell.
Coarse textured printed ink, NOT digital smooth painting, not anime, no photography.
The eyes are at 35 percent from the top and the face occupies 50-65 percent of the cell width.
Important props are just below the face above chest level.
Show the costumes extending to lower edge, shading to dark at bottom.
Left vertical third: mechanical wolf.
Dark wild wolf with a magnificent angular lupine head in intricately engraved burnished bronze and dark gunmetal armor, copper gears at temples, black fur, ears pricked, cool narrow teal eyes, dignified serious stare, mouth completely closed, no visible teeth.
A heavy midnight cloak with gold gear-shaped clasp.
Behind is a teal moon, silhouette of clocktower and chimney stacks. 
Center vertical third: The spirit medium.
A striking, mysterious mature adult man with flowing silver-black hair and dark stubble, face tipped slightly up, eyes closed in trance, deep dark teal embroidered high collar robe with golden arcane trim.
One hand up by his face with a glowing pale sea green spirit butterfly on his fingertips, other holds a brass bell.
Luminous green mist and ancient forest, ruins.
Right vertical third: Cupid the adult female angel archer.
A proud, spirited young adult woman, freckled, wavy auburn hair blowing, piercing eyes, uplifted chin, slight knowing smile, small gold laurel wreath and folded ivory wings.
Rosy red velvet tunic delicately embroidered in gold, a gold bow and arrow with red heart shaped head held upright next to cheek.
Sunset pink moon and climbing roses. 
THREE equal width portraits in ONE row.
Full bleed hard seams.
No lettering, gap, titles or borders.
