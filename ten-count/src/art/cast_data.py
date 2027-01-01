# look of each fighter; fighting style lives in campaign.js
T=lambda *a:list(a)
def eyes(n,w): return [(f'eyes/{s}-{n}',w) for s in('l-eye','r-eye')]
def both(d,n,w): return [(f'{d}/{s}-{n}',w) for s in('l','r')]
CAST=[
 dict(id='pell',name='PELL',race=dict(caucasian=1),muscle=.74,weight=.40,defn=.45,height=-.1,
  face=[('head/head-oval',.2),('nose/nose-point-up',.5),('nose/nose-scale-vert-decr',.3),('chin/chin-width-decr',.35),*both('ears','ear-wing-incr',.8),*both('ears','ear-scale-incr',.4),('mouth/mouth-scale-horiz-decr',.3)],
  skin=('skin_young_caucasian_male2_bare','skin_young_caucasian_male_bare',.6),tone=(.98,.90,.86),hair=(.20,.075,.028),style='short',beard='none',trunks=((.02,.16,.07),(.80,.76,.66),(.80,.76,.66)),glove=(.03,.30,.12),boot=(.03,.20,.09)),
 dict(id='vance',name='VANCE',race=dict(african=1),muscle=.95,weight=.22,defn=.75,height=.22,
  face=[('head/head-rectangular',.5),('head/head-scale-vert-incr',.3),('chin/chin-height-incr',.3),('nose/nose-width2-incr',.3),*both('cheek','cheek-bones-incr',.5)],
  skin=('skin_young_african_male_bare','skin_young_african_male_bare',.5),tone=(1.45,1.35,1.28),hair=(.008,.007,.007),style='fade',beard='moustache',trunks=((.11,.02,.22),(.75,.75,.78),(.75,.75,.78)),glove=(.22,.05,.42),boot=(.14,.03,.26)),
 dict(id='tarr',name='TARR',race=dict(caucasian=1),muscle=1.,weight=1.0,defn=.28,height=.25,
  face=[('head/head-square',.9),('head/head-fat-incr',.6),('nose/nose-scale-horiz-incr',.9),('nose/nose-hump-incr',.8),('nose/nose-volume-incr',.5),('chin/chin-width-incr',.9),('chin/chin-bones-incr',.5),('neck/neck-scale-horiz-incr',.6),('head/head-age-incr',.5),('forehead/forehead-nubian-decr',.3),*both('ears','ear-scale-incr',.3)],
  skin=('skin_middleage_caucasian_male_bare','skin_middleage_caucasian_male_bare',.5),tone=(.90,.76,.68),hair=(.055,.030,.018),style='bald',beard='full',trunks=((.055,.058,.065),(.75,.22,.02),(.75,.22,.02)),glove=(.10,.105,.12),boot=(.06,.06,.07)),
 dict(id='okada',name='OKADA',race=dict(asian=1),muscle=.95,weight=.30,defn=.80,height=-.25,
  face=[('head/head-diamond',.4),*both('cheek','cheek-bones-incr',.5),('chin/chin-prominent-incr',.2),('nose/nose-hump-decr',.3)],
  skin=('skin_young_asian_male_bare','skin_young_asian_male_bare',.5),tone=(.90,.80,.72),hair=(.010,.009,.010),style='short',beard='none',trunks=((.60,.60,.58),(.0,.28,.30),(.0,.28,.30)),glove=(.0,.34,.36),boot=(.50,.50,.49)),
 dict(id='moreau',name='MOREAU',race=dict(african=1),muscle=1.,weight=.55,defn=.60,height=.1,
  face=[('head/head-square',.6),('chin/chin-width-incr',.6),('nose/nose-scale-horiz-incr',.5),('nose/nose-volume-incr',.4),('forehead/forehead-nubian-incr',.4),('mouth/mouth-angles-down',.5),('head/head-age-incr',.3)],
  skin=('skin_middleage_african_male_bare','skin_middleage_african_male_bare',.5),tone=(1.28,1.18,1.12),hair=(.012,.011,.011),style='receding',beard='goatee',trunks=((.018,.03,.10),(.62,.62,.64),(.62,.62,.64)),glove=(.62,.60,.56),boot=(.02,.035,.11)),
 dict(id='cruz',name='CRUZ',race=dict(caucasian=.6,african=.25,asian=.15),muscle=1.02,weight=.42,defn=.75,height=-.05,
  face=[('head/head-triangular',.4),('nose/nose-curve-convex',.6),('nose/nose-point-down',.4),*eyes('bag-incr',.3),('chin/chin-cleft-incr',.7),('mouth/mouth-scale-horiz-incr',.4)],
  skin=('skin_young_caucasian_male_bare','skin_young_caucasian_male2_bare',.6),tone=(.64,.50,.40),hair=(.012,.009,.008),style='fade',beard='moustache',trunks=((.62,.20,.01),(.02,.02,.022),(.02,.02,.022)),glove=(.72,.26,.01),boot=(.02,.02,.022)),
 dict(id='hale',name='HALE',race=dict(caucasian=1),muscle=1.05,weight=.50,defn=.85,height=.35,
  face=[('head/head-invertedtriangular',.5),('head/head-fat-decr',.5),*both('cheek','cheek-bones-incr',.8),*both('cheek','cheek-volume-decr',.5),('nose/nose-scale-depth-incr',.3),('chin/chin-height-incr',.4),('mouth/mouth-upperlip-volume-decr',.5),('forehead/forehead-nubian-decr',.4)],
  skin=('skin_young_caucasian_male_bare','skin_young_caucasian_male2_bare',.5),tone=(1.0,.88,.83),hair=(.050,.022,.010),style='mohawk',beard='full',trunks=((.70,.70,.70),(.45,.01,.015),(.45,.01,.015)),glove=(.62,.60,.58),boot=(.62,.62,.62)),
 dict(id='cole',name='COLE',race=dict(african=1),muscle=1.06,weight=.34,defn=.95,height=.60,
  face=[('head/head-oval',.5),('head/head-fat-decr',.5),('head/head-scale-vert-incr',.4),('chin/chin-prominent-incr',.4),*both('cheek','cheek-volume-decr',.3),('nose/nose-width1-incr',.3)],
  skin=('skin_young_african_male_bare','skin_young_african_male_bare',.5),tone=(1.0,.92,.87),hair=(.008,.007,.007),style='bald',beard='goatee',trunks=((.02,.02,.022),(.36,.62,.02),(.36,.62,.02)),glove=(.34,.58,.02),boot=(.02,.02,.022)),
 dict(id='amari',name='AMARI',race=dict(asian=.7,caucasian=.3),muscle=1.05,weight=.38,defn=.95,height=.15,
  face=[('head/head-rectangular',.5),('chin/chin-width-incr',.3),('chin/chin-bones-incr',.4),*both('cheek','cheek-bones-incr',.4),('eyebrows/eyebrows-angle-down',.6),('nose/nose-hump-incr',.3)],
  skin=('skin_middleage_asian_male_bare','skin_young_asian_male_bare',.5),tone=(.76,.64,.55),hair=(.010,.009,.010),style='fade',beard='goatee',trunks=((.30,.31,.34),(.02,.02,.022),(.02,.02,.022)),glove=(.025,.025,.028),boot=(.30,.31,.34)),
 dict(id='steele',name='STEELE',base=True,skin=('skin_young_caucasian_male_bare','skin_middleage_caucasian_male_bare',.5),tone=(.80,.665,.56),hair=(.020,.013,.010),style='short',beard='stubble',scar=True,trunks=((.012,.012,.014),(.70,.42,.08),(.80,.50,.14)),glove=(.62,.36,.05),boot=(.012,.012,.014)),
]
