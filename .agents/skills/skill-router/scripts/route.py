#!/usr/bin/env python3
"""Suggest a native project skill without hooks or third-party dependencies."""
import json
import sys
import unicodedata

raw=' '.join(sys.argv[1:])
text=''.join(c for c in unicodedata.normalize('NFD',raw.lower()) if unicodedata.category(c)!='Mn').replace('đ','d')
game=('game','npc','vfx','combat','animation','chien dau','nhan vat','di ai','quanh nha','tile map')
imports=('skill','router','import','chuyen doi')
skills=[]
if any(w in text for w in imports):skills.append('skill-router')
if any(w in text for w in game):skills.append('game-studio')
print(json.dumps({'request':raw,'skills':skills,'needs_context_review':True},ensure_ascii=False))
