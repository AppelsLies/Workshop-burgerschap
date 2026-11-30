# Legende

`Legende.ai` bevat de handgetekende coderingen (laag 2). Na een aanpassing haalt `extract.py` de tekens eruit als vectorvormen, en `pockets.py` berekent de binnenkant van de home-vormen voor de kleur van de "enough"-vraag:

```bash
python3 extract.py Legende.ai legend.json && python3 pockets.py legend.json
```

Daarna gaat `legend.json` als `LEGEND` in `prototype/index.html`. Nodig: `pip install pymupdf pillow`.
