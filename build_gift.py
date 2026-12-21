#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
다온랩 맞춤 선물상자 생성기 — build_gift.py
──────────────────────────────────────────────────────────────
주문 1건마다 「받는 분 · 보내는 분 이름」과 「카톡 미리보기(OG) 제목」을 넣은
전용 선물상자 페이지를 만들어 GitHub Pages 저장소의 g/{slug}/index.html 로 저장합니다.

기본 사용 예)
  python3 build_gift.py \\
      --to "지수" --from "민지" \\
      --title "🎂 생일 축하해요! ✨" \\
      --msg $'지수야, 생일 진짜 축하해!\\n올해는 좋은 일만 가득하길 바라.' \\
      --gift "카페 기프티콘도 같이 보냈어! 편하게 써~" \\
      --og-mode names

  → daonlabgift-pages/g/{랜덤 6자리}/index.html
  → 배포 후 주소: https://daonlabgift.github.io/g/{slug}/

카톡 미리보기 모드 (--og-mode):
  names       🎂 {to}님 생일 축하해요! {from}님이 보낸 선물상자 (테마별 문구는 --theme 참고)
  private     🎁 도착한 선물이 있어요! · {from}님이 보낸 깜짝 선물상자
  anonymous   🎁 도착한 선물이 있어요!
  ※ 어느 모드든 페이지를 열면 카드 안에는 받는 분·보내는 분 이름이 그대로 나옵니다.
    (비공개 모드는 '카톡 미리보기'에서만 이름을 숨기는 선택입니다.)
  ※ --og-mode names 는 --to(받는 분)가 꼭 있어야 합니다.

테마 (--theme · 기본 birthday):
  birthday  생일 축하            (hbd/dao_before.png · dao_after.png)
  thanks    감사·응원             assets/thanks_{before,after}.png
  newyear   새해·설날             assets/newyear_{before,after}.png
  love      사랑·기념일           assets/love_{before,after}.png
  xmas      크리스마스·연말        assets/xmas_{before,after}.png
  pass      졸업·입학·합격         assets/pass_{before,after}.png
  sweet     발렌타인·화이트데이    assets/sweet_{before,after}.png
  luxury    심플·고급             assets/luxury_{before,after}.png
  party     파스텔 풍선 파티       assets/party_{before,after}.png
  ※ 테마를 바꾸면 열기 전/열린 후 이미지와 og:image, 기본 제목·날짜 태그가 테마에 맞게 바뀝니다.

생략했을 때의 기본값:
  --from      다온랩
  --title     🎂 생일 축하해요! ✨   (제목 안의 {to} 는 받는 분 이름으로 바뀜)
  --msg       {from}님이 정성껏 준비한 기본 생일 편지
  --gift      {from}님이 준비한 깜짝 선물을 함께 보냈어요! 확인해 주세요
              (--gift "" 로 비우면 선물 안내 박스가 숨겨집니다)
  --slug      소문자+숫자 6자리 랜덤 코드 자동 생성 (이미 있는 코드면 다시 뽑음)

그 밖의 옵션:
  --dry-run   파일을 쓰지 않고, 만들어질 미리보기 제목·경로만 확인
  --force     같은 slug 폴더가 이미 있어도 덮어쓰기 (기본은 덮어쓰지 않음)
  --deploy    파일 생성 후 git add · commit · push → 배포 반영(HTTP 200)까지 확인
  --self-test 템플릿·치환·이스케이프·3가지 OG 모드 자체 점검 (파일 없음)

이 스크립트는 hbd/index.html (최신 생일 선물상자 템플릿)을 원본으로 사용합니다.
공용 일러스트는 g/{slug}/ 에서 ../../hbd/dao_before.png · dao_after.png 를 참조하고,
카톡 미리보기 og:image 는 절대 주소 https://daonlabgift.github.io/hbd/dao_before.png 를 씁니다.
"""
from __future__ import annotations

import argparse
import html
import re
import secrets
import string
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

PAGES_DIR = Path(__file__).resolve().parent
TEMPLATE_PATH = PAGES_DIR / "hbd" / "index.html"
SITE = "https://daonlabgift.github.io"

OG_MODES = ("names", "private", "anonymous")
SLUG_ALPHABET = string.ascii_lowercase + string.digits
SLUG_RE = re.compile(r"^[a-z0-9]{3,32}$")
SLUG_LEN = 6

DEFAULT_FROM = "다온랩"
DEFAULT_TITLE = "🎂 생일 축하해요! ✨"
DEFAULT_GIFT_TAIL = "님이 준비한 깜짝 선물을 함께 보냈어요! 확인해 주세요"
DEFAULT_DESC = "선물상자를 콕 눌러 다오가 준비한 선물을 열어보세요 🎁"
DEFAULT_MSG = (
    "{sender}님이 정성껏 준비한 깜짝 선물이에요.\n"
    "작은 선물이지만 마음 담아 보내드립니다.\n"
    "다가오는 2027년 새로운 한 해도 건강하시고\n"
    "좋은 일만 가득하시길 응원할게요!"
)

# ─────────────────────────── 테마 카탈로그 ───────────────────────────
# before/after: 저장소(PAGES_DIR) 기준 상대 경로 · og_image: 카톡 미리보기 절대 주소
# size: og:image:width/height 메타용 열기 전 이미지 픽셀 크기
THEMES = {
    "birthday": dict(
        label="생일 축하", date_tag="2026 · HAPPY BIRTHDAY",
        before="hbd/dao_before.png", after="hbd/dao_after.png",
        og_image=f"{SITE}/hbd/dao_before.png", size=(459, 760),
        names_og="🎂 {to}님 생일 축하해요! {sender}님이 보낸 선물상자",
        default_title="🎂 생일 축하해요! ✨", default_msg=DEFAULT_MSG,
    ),
    "thanks": dict(
        label="감사·응원", date_tag="THANK YOU · 감사",
        before="assets/thanks_before.png", after="assets/thanks_after.png",
        og_image=f"{SITE}/assets/thanks_before.png", size=(628, 760),
        names_og="🌿 {to}님, 정말 감사합니다! {sender}님이 보낸 선물상자",
        default_title="🌿 정말 감사합니다",
        default_msg=(
            "{sender}님이 정성껏 준비한 감사 선물이에요.\n"
            "작은 선물이지만 마음 담아 보내드립니다.\n"
            "따뜻한 한 해 보내시길 바랄게요!"
        ),
    ),
    "newyear": dict(
        label="새해·설날", date_tag="2027 · 정미년 새해",
        before="assets/newyear_before.png", after="assets/newyear_after.png",
        og_image=f"{SITE}/assets/newyear_before.png", size=(610, 760),
        names_og="🎍 {to}님, 새해 복 많이 받으세요! {sender}님이 보낸 선물상자",
        default_title="🎍 새해 복 많이 받으세요",
        default_msg=(
            "{sender}님이 정성껏 준비한 새해 선물이에요.\n"
            "새해에는 건강하고 복된 일만 가득하시길 바랍니다.\n"
            "2027 정미년 한 해도 다오가 함께할게요!"
        ),
    ),
    "love": dict(
        label="사랑·기념일", date_tag="ANNIVERSARY · 사랑",
        before="assets/love_before.png", after="assets/love_after.png",
        og_image=f"{SITE}/assets/love_before.png", size=(479, 760),
        names_og="💗 {to}님, 사랑해요! {sender}님이 보낸 선물상자",
        default_title="💌 사랑합니다",
        default_msg=(
            "{sender}님이 정성껏 준비한 사랑의 선물이에요.\n"
            "작은 선물이지만 마음 담아 보내드립니다.\n"
            "함께하는 모든 날이 행복하시길 바랄게요!"
        ),
    ),
    "xmas": dict(
        label="크리스마스·연말", date_tag="2026 · MERRY CHRISTMAS",
        before="assets/xmas_before.png", after="assets/xmas_after.png",
        og_image=f"{SITE}/assets/xmas_before.png", size=(1024, 1024),
        names_og="🎄 {to}님, 메리 크리스마스! {sender}님이 보낸 선물상자",
        default_title="🎄 메리 크리스마스",
        default_msg=(
            "{sender}님이 정성껏 준비한 크리스마스 선물이에요.\n"
            "작은 선물이지만 마음 담아 보내드립니다.\n"
            "따뜻한 연말 보내시고, 새해에는 좋은 일만 가득하시길!"
        ),
    ),
    "pass": dict(
        label="졸업·입학·합격", date_tag="CONGRATS · 합격·졸업",
        before="assets/pass_before.png", after="assets/pass_after.png",
        og_image=f"{SITE}/assets/pass_before.png", size=(1024, 1024),
        names_og="🎓 {to}님, 합격·졸업 축하해요! {sender}님이 보낸 선물상자",
        default_title="🎓 합격·졸업을 진심으로 축하해요",
        default_msg=(
            "{sender}님이 정성껏 준비한 축하 선물이에요.\n"
            "그동안 정말 고생 많았어요.\n"
            "새로운 출발을 진심으로 응원할게요!"
        ),
    ),
    "sweet": dict(
        label="발렌타인·화이트데이", date_tag="SWEET DAY · 달콤한 선물",
        before="assets/sweet_before.png", after="assets/sweet_after.png",
        og_image=f"{SITE}/assets/sweet_before.png", size=(1024, 1024),
        names_og="🍫 {to}님, 달콤한 선물이 도착했어요! {sender}님이 보낸 선물상자",
        default_title="🍫 달콤한 하루 보내세요",
        default_msg=(
            "{sender}님이 정성껏 준비한 달콤한 선물이에요.\n"
            "초콜릿처럼 달콤한 마음만 가득 담았어요.\n"
            "오늘 하루도 기분 좋은 일만 가득하길!"
        ),
    ),
    "luxury": dict(
        label="심플·고급", date_tag="PREMIUM GIFT · 특별한 선물",
        before="assets/luxury_before.png", after="assets/luxury_after.png",
        og_image=f"{SITE}/assets/luxury_before.png", size=(1024, 1024),
        names_og="✨ {to}님께 특별한 선물이 도착했어요 · {sender}님이 보낸 선물상자",
        default_title="✨ 당신께 드리는 특별한 선물",
        default_msg=(
            "{sender}님이 정성껏 준비한 특별한 선물이에요.\n"
            "언제나 감사한 마음을 담아 보내드립니다.\n"
            "좋은 일만 가득하시길 바랍니다."
        ),
    ),
    "party": dict(
        label="파스텔 풍선 파티", date_tag="PARTY · 생일 축하",
        before="assets/party_before.png", after="assets/party_after.png",
        og_image=f"{SITE}/assets/party_before.png", size=(1024, 1024),
        names_og="🎉 {to}님, 생일 파티 시작! {sender}님이 보낸 선물상자",
        default_title="🎉 생일 파티 시작!",
        default_msg=(
            "{sender}님이 정성껏 준비한 파티 선물이에요.\n"
            "오늘은 주인공의 날!\n"
            "신나는 생일 보내고 좋은 일만 가득하길 바랄게요!"
        ),
    ),
}
THEME_NAMES = tuple(THEMES.keys())

MAX_TO = 24
MAX_FROM = 24
MAX_TITLE = 60
MAX_MSG = 800
MAX_GIFT = 120


# ─────────────────────────── 입력 정리 ───────────────────────────

def esc(value: str) -> str:
    """HTML 본문·속성용 이스케이프."""
    return html.escape(value, quote=True)


def clean_line(value: str | None, max_len: int, label: str) -> str:
    """이름·제목·선물 안내처럼 한 줄로 들어가는 값 정리."""
    if value is None:
        return ""
    text = re.sub(r"\s+", " ", str(value).replace("\u00a0", " ")).strip()
    if len(text) > max_len:
        raise ValueError(f"{label}은(는) {max_len}자 이하여야 합니다 (현재 {len(text)}자)")
    return text


def clean_message(value: str | None) -> str:
    """편지 본문 정리 — 실제 줄바꿈과 리터럴 \\n 를 모두 줄바꿈으로 인정."""
    if value is None:
        return ""
    text = str(value).replace("\r\n", "\n").replace("\r", "\n").replace("\\n", "\n").strip()
    if len(text) > MAX_MSG:
        raise ValueError(f"편지 본문(--msg)은 {MAX_MSG}자 이하여야 합니다 (현재 {len(text)}자)")
    return text


# ─────────────────────────── OG 제목 ───────────────────────────

def build_og_title(mode: str, to: str, sender: str, theme: str = "birthday") -> str:
    if theme not in THEMES:
        raise ValueError(f"알 수 없는 --theme: {theme} (가능한 값: {', '.join(THEME_NAMES)})")
    if mode == "names":
        return THEMES[theme]["names_og"].format(to=to, sender=sender)
    if mode == "private":
        return f"🎁 도착한 선물이 있어요! · {sender}님이 보낸 깜짝 선물상자"
    if mode == "anonymous":
        return "🎁 도착한 선물이 있어요!"
    raise ValueError(f"알 수 없는 --og-mode: {mode} (가능한 값: {', '.join(OG_MODES)})")


def build_description(mode: str, to: str, sender: str) -> str:
    if mode == "names":
        return f"{to}님께 {sender}님이 깜짝 선물을 보냈어요! 선물상자를 콕 눌러 열어보세요 🎁"
    return DEFAULT_DESC


# ─────────────────────────── 템플릿 치환 ───────────────────────────

def _sub1(text: str, old: str, new: str, label: str) -> str:
    count = text.count(old)
    if count != 1:
        raise RuntimeError(
            f"템플릿 변경 감지: '{label}' 위치가 {count}곳 발견됐습니다 (정확히 1곳이어야 함). "
            f"hbd/index.html 을 확인한 뒤 build_gift.py 를 맞춰 주세요."
        )
    return text.replace(old, new, 1)


def _resub1(text: str, pattern: re.Pattern, repl: str, label: str) -> str:
    matches = list(pattern.finditer(text))
    if len(matches) != 1:
        raise RuntimeError(
            f"템플릿 변경 감지: '{label}' 패턴이 {len(matches)}곳 발견됐습니다 (정확히 1곳이어야 함). "
            f"hbd/index.html 을 확인한 뒤 build_gift.py 를 맞춰 주세요."
        )
    return text[: matches[0].start()] + repl + text[matches[0].end():]


RE_COMMENT = re.compile(r"<!--\n  다온랩 생일 선물상자 \(시연용 데모 · 범용 샘플\)\n.*?-->", re.S)
RE_LETTER = re.compile(r'      <p class="letter">\n.*?\n      </p>', re.S)
RE_GIFT = re.compile(r'      <!-- ▼ 선물 안내.*?<!-- ▲ 선물 안내 끝 ▲ -->\n?', re.S)

TO_LINE_CSS = """.to-line {
  margin: 12px 0 0;
  font-family: var(--font-hand);
  font-weight: 400;
  font-size: clamp(23px, 5.8vw, 27px);
  line-height: 1.25;
  color: #A9482F;
  letter-spacing: .01em;
  word-break: keep-all;
}

.title {"""


def render_page(
    *,
    slug: str,
    to: str = "",
    sender: str = DEFAULT_FROM,
    title: str = "",
    message: str = "",
    gift: str | None = None,
    og_mode: str = "names",
    theme: str = "birthday",
    template_html: str | None = None,
) -> str:
    """주문 1건의 HTML 전체를 만들어 반환한다."""
    if not SLUG_RE.match(slug or ""):
        raise ValueError("slug 는 소문자 영문 + 숫자 3~32자만 쓸 수 있습니다 (예: k8m2p7)")
    if og_mode not in OG_MODES:
        raise ValueError(f"알 수 없는 --og-mode: {og_mode} (가능한 값: {', '.join(OG_MODES)})")
    if theme not in THEMES:
        raise ValueError(f"알 수 없는 --theme: {theme} (가능한 값: {', '.join(THEME_NAMES)})")
    th = THEMES[theme]

    to = clean_line(to, MAX_TO, "받는 분(--to)")
    sender = clean_line(sender, MAX_FROM, "보내는 분(--from)") or DEFAULT_FROM
    if og_mode == "names" and not to:
        raise ValueError(
            "이름 공개형(--og-mode names)은 --to(받는 분) 이름이 꼭 필요합니다. "
            "이름을 숨기려면 --og-mode private 또는 anonymous 를 쓰세요."
        )
    if og_mode == "private" and not sender:
        raise ValueError("이름 비공개형(--og-mode private)은 --from(보내는 분)이 필요합니다.")

    title = clean_line(title, MAX_TITLE, "제목(--title)")
    title = title.replace("{to}", to) if title else th["default_title"]

    message = clean_message(message)
    if not message:
        message = th["default_msg"].format(sender=sender)

    # gift: None → 기본 문구 / "" → 박스 숨김 / 텍스트 → 그 문구
    if gift is None:
        gift_text = f"{sender}{DEFAULT_GIFT_TAIL}"
    else:
        gift_text = clean_line(gift, MAX_GIFT, "선물 안내(--gift)")

    sender_line = sender if sender.endswith(("드림", "올림", "씀")) else f"{sender} 드림"

    og_title = build_og_title(og_mode, to, sender, theme)
    description = build_description(og_mode, to, sender)
    page_url = f"{SITE}/g/{slug}/"

    tpl = template_html if template_html is not None else TEMPLATE_PATH.read_text(encoding="utf-8")
    out = tpl

    # 1) 헤더 주석
    new_comment = (
        "<!--\n"
        f"  다온랩 맞춤 선물상자 — 주문별 전용 페이지 (주문 코드: {slug} · 미리보기 모드: {og_mode} · 테마: {theme})\n"
        f"  · 공용 일러스트: ../../{th['before']} (열기 전) · ../../{th['after']} (열린 후)\n"
        "  · 카톡 미리보기 제목은 og:title / twitter:title 에 들어 있습니다. 검색엔진 노출은 noindex.\n"
        "  · 이 파일은 build_gift.py 로 생성된 주문 페이지입니다. 직접 고치지 마세요.\n"
        "-->"
    )
    out = _resub1(out, RE_COMMENT, new_comment, "헤더 주석")

    # 2) head 메타
    out = _sub1(
        out,
        "<title>🎂 생일 축하해요! 다오의 깜짝 선물상자</title>",
        f"<title>{esc(og_title)}</title>",
        "<title>",
    )
    out = _sub1(
        out,
        '<meta name="description" content="선물상자를 콕 눌러 다오가 준비한 선물을 열어보세요 🎁">',
        f'<meta name="description" content="{esc(description)}">\n'
        '<meta name="robots" content="noindex, nofollow">',
        "meta description",
    )
    out = _sub1(
        out,
        '<link rel="canonical" href="https://daonlabgift.github.io/hbd/">',
        f'<link rel="canonical" href="{esc(page_url)}">',
        "canonical",
    )
    out = _sub1(
        out,
        '<meta property="og:title" content="🎂 생일 축하해요! 다오의 깜짝 선물상자">',
        f'<meta property="og:title" content="{esc(og_title)}">',
        "og:title",
    )
    out = _sub1(
        out,
        '<meta property="og:description" content="선물상자를 콕 눌러 다오가 준비한 선물을 열어보세요 🎁">',
        f'<meta property="og:description" content="{esc(description)}">',
        "og:description",
    )
    out = _sub1(
        out,
        '<meta property="og:url" content="https://daonlabgift.github.io/hbd/">',
        f'<meta property="og:url" content="{esc(page_url)}">',
        "og:url",
    )
    out = _sub1(
        out,
        '<meta name="twitter:title" content="🎂 생일 축하해요! 다오의 깜짝 선물상자">',
        f'<meta name="twitter:title" content="{esc(og_title)}">',
        "twitter:title",
    )
    out = _sub1(
        out,
        '<meta name="twitter:description" content="선물상자를 콕 눌러 다오가 준비한 선물을 열어보세요 🎁">',
        f'<meta name="twitter:description" content="{esc(description)}">',
        "twitter:description",
    )
    # 테마별 og:image · 크기 · twitter:image (열기 전 이미지)
    out = _sub1(
        out,
        '<meta property="og:image" content="https://daonlabgift.github.io/hbd/dao_before.png">',
        f'<meta property="og:image" content="{esc(th["og_image"])}">',
        "og:image",
    )
    out = _sub1(
        out,
        '<meta property="og:image:width" content="459">',
        f'<meta property="og:image:width" content="{th["size"][0]}">',
        "og:image:width",
    )
    out = _sub1(
        out,
        '<meta property="og:image:height" content="760">',
        f'<meta property="og:image:height" content="{th["size"][1]}">',
        "og:image:height",
    )
    out = _sub1(
        out,
        '<meta name="twitter:image" content="https://daonlabgift.github.io/hbd/dao_before.png">',
        f'<meta name="twitter:image" content="{esc(th["og_image"])}">',
        "twitter:image",
    )

    # 3) CSS — 받는 분 이름(To.) 손글씨 스타일 추가
    out = _sub1(out, ".title {\n  margin: 12px 0 12px;", TO_LINE_CSS + "\n  margin: 12px 0 12px;", "title CSS")

    # 4) 카드 — 받는 분(To.) + 큰 제목 · 테마별 날짜 태그/라벨
    to_line = f'      <p class="to-line">To. {esc(to)}님</p>\n' if to else ""
    out = _sub1(
        out,
        '      <h1 class="title">🎂 생일 축하해요! ✨</h1>',
        f'{to_line}      <h1 class="title">{esc(title)}</h1>',
        "카드 제목",
    )
    out = _sub1(
        out,
        '    <span class="date-tag">2026 · HAPPY BIRTHDAY</span>',
        f'    <span class="date-tag">{esc(th["date_tag"])}</span>',
        "날짜 태그",
    )
    out = _sub1(
        out,
        'aria-label="생일 축하 카드"',
        f'aria-label="{esc(th["label"])} 카드"',
        "카드 라벨",
    )

    # 5) 편지 본문
    letter_lines = [esc(line) for line in message.split("\n")]
    letter_html = (
        '      <p class="letter">\n'
        "        " + "<br>\n        ".join(letter_lines) + "\n"
        "      </p>"
    )
    out = _resub1(out, RE_LETTER, letter_html, "편지 본문")

    # 6) 선물 안내 박스 (빈 값이면 숨김)
    if gift_text:
        gift_html = (
            '      <div class="gift-note">\n'
            f'        <p><span class="gift-emoji" aria-hidden="true">🎁</span> {esc(gift_text)}</p>\n'
            "      </div>\n"
        )
    else:
        gift_html = ""
    out = _resub1(out, RE_GIFT, gift_html, "선물 안내 박스")

    # 7) 보내는 분 서명
    out = _sub1(
        out,
        '      <p class="sender">소현 드림</p>',
        f'      <p class="sender">{esc(sender_line)}</p>',
        "보내는 분 서명",
    )

    # 8) 이미지 — 테마별 공용 일러스트 상대경로 (g/{slug}/ 에서 ../../)
    before_rel, after_rel = f"../../{th['before']}", f"../../{th['after']}"
    out = _sub1(
        out,
        '<img class="hero-art" src="dao_before.png"',
        f'<img class="hero-art" src="{before_rel}"',
        "열기 전 이미지",
    )
    out = _sub1(
        out,
        '<img src="dao_after.png"',
        f'<img src="{after_rel}"',
        "열린 후 이미지",
    )

    # 9) 안전 점검 — 데모에 있던 이름·경로가 남아 있지 않아야 함
    for banned in ("소현", "실장"):
        if banned in out:
            raise RuntimeError(f"생성 결과에 데모 문구 '{banned}' 가 남아 있습니다. 템플릿을 확인하세요.")
    if 'src="dao_before.png"' in out or 'src="dao_after.png"' in out:
        raise RuntimeError("이미지 상대경로가 테마 경로로 바뀌지 않았습니다.")

    return out


# ─────────────────────────── 저장·배포 ───────────────────────────

def new_slug(pages_dir: Path = PAGES_DIR) -> str:
    for _ in range(200):
        slug = "".join(secrets.choice(SLUG_ALPHABET) for _ in range(SLUG_LEN))
        if not (pages_dir / "g" / slug).exists():
            return slug
    raise RuntimeError("빈 slug 를 찾지 못했습니다. 다시 시도해 주세요.")


def write_page(slug: str, page_html: str, pages_dir: Path = PAGES_DIR, force: bool = False) -> Path:
    target_dir = pages_dir / "g" / slug
    target = target_dir / "index.html"
    if target.exists() and not force:
        raise FileExistsError(
            f"이미 {target} 가 있습니다. 덮어쓰려면 --force 를 붙이세요 (다른 고객 페이지가 아닌지 먼저 확인)."
        )
    target_dir.mkdir(parents=True, exist_ok=True)
    target.write_text(page_html, encoding="utf-8")
    return target


def _run_git(pages_dir: Path, args: list[str]) -> None:
    proc = subprocess.run(["git", "-C", str(pages_dir), *args], capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)} 실패:\n{proc.stdout}\n{proc.stderr}")


def deploy_page(slug: str, pages_dir: Path = PAGES_DIR) -> None:
    _run_git(pages_dir, ["add", f"g/{slug}/index.html"])
    _run_git(pages_dir, ["commit", "-m", f"선물상자 주문 페이지 추가: g/{slug}"])
    _run_git(pages_dir, ["push", "origin", "main"])


def verify_live(slug: str, expected_og_title: str, timeout_s: int = 120) -> bool:
    url = f"{SITE}/g/{slug}/"
    deadline = time.time() + timeout_s
    attempt = 0
    while time.time() < deadline:
        attempt += 1
        try:
            req = urllib.request.Request(
                f"{url}?_={int(time.time())}",
                headers={"User-Agent": "daonlab-build_gift/1.0", "Cache-Control": "no-cache"},
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                body = resp.read().decode("utf-8", "replace")
            m = re.search(r'<meta property="og:title" content="([^"]*)"', body)
            if resp.status == 200 and m and html.unescape(m.group(1)) == expected_og_title:
                print(f"✅ 배포 확인 [{attempt}회]: HTTP 200 · og:title 일치 — {url}")
                return True
            print(f"   [{attempt}회] 아직 반영 전 (HTTP {resp.status}) — 5초 뒤 다시 확인")
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            print(f"   [{attempt}회] 대기 중 ({exc}) — 5초 뒤 다시 확인")
        time.sleep(5)
    print(f"⚠️ {timeout_s}초 안에 배포를 확인하지 못했습니다. 1~2분 뒤 URL을 직접 열어 확인하세요: {url}")
    return False


# ─────────────────────────── 자체 점검 ───────────────────────────

def self_test() -> None:
    tpl = TEMPLATE_PATH.read_text(encoding="utf-8")
    checked = 0

    def check(cond: bool, msg: str) -> None:
        nonlocal checked
        checked += 1
        if not cond:
            raise AssertionError(msg)

    def og_title_of(page: str) -> str:
        m = re.search(r'<meta property="og:title" content="([^"]*)"', page)
        return html.unescape(m.group(1)) if m else ""

    # 1) names 모드 + 기본값
    p = render_page(slug="abc123", to="지수", sender="민지", og_mode="names", template_html=tpl)
    check(og_title_of(p) == "🎂 지수님 생일 축하해요! 민지님이 보낸 선물상자", "names og:title 불일치")
    check("<title>🎂 지수님 생일 축하해요! 민지님이 보낸 선물상자</title>" in p, "names <title> 불일치")
    check('<p class="to-line">To. 지수님</p>' in p, "받는 분 To. 줄 누락")
    check('<h1 class="title">🎂 생일 축하해요! ✨</h1>' in p, "기본 제목 불일치")
    check('<p class="sender">민지 드림</p>' in p, "보내는 분 서명 불일치")
    check("민지님이 정성껏 준비한 깜짝 선물이에요." in p, "기본 편지에 보내는 분 치환 누락")
    check("민지님이 준비한 깜짝 선물을 함께 보냈어요!" in p, "기본 선물 안내 치환 누락")
    check('content="https://daonlabgift.github.io/g/abc123/"' in p, "og:url/canonical 불일치")
    check('href="https://daonlabgift.github.io/hbd/"' not in p, "hbd canonical 잔존")
    check('<meta name="robots" content="noindex, nofollow">' in p, "noindex 메타 누락")
    check('src="../../hbd/dao_before.png"' in p and 'src="../../hbd/dao_after.png"' in p, "이미지 상대경로 불일치")
    check('content="https://daonlabgift.github.io/hbd/dao_before.png"' in p, "og:image 절대경로 불일치")
    check("소현" not in p and "실장" not in p, "데모 이름 잔존")
    check(".to-line {" in p, "to-line CSS 누락")

    # 2) private 모드
    p = render_page(slug="priv01", to="지수", sender="민지", og_mode="private", template_html=tpl)
    check(og_title_of(p) == "🎁 도착한 선물이 있어요! · 민지님이 보낸 깜짝 선물상자", "private og:title 불일치")
    check('content="🎁 도착한 선물이 있어요! · 민지님이 보낸 깜짝 선물상자"' in p, "private og:title 메타 불일치")
    check('<p class="to-line">To. 지수님</p>' in p, "private: 페이지 안 받는 분 이름은 보여야 함")
    check('<p class="sender">민지 드림</p>' in p, "private: 페이지 안 보내는 분 표시")
    m_desc = re.search(r'<meta property="og:description" content="([^"]*)"', p)
    check(m_desc is not None and "지수" not in m_desc.group(1) and "민지" not in m_desc.group(1),
          "private: 미리보기 설명에 이름 누출")

    # 3) anonymous 모드
    p = render_page(slug="anon01", to="지수", sender="민지", og_mode="anonymous", template_html=tpl)
    check(og_title_of(p) == "🎁 도착한 선물이 있어요!", "anonymous og:title 불일치")
    check("민지님이 보낸 깜짝 선물상자" not in p.split("</head>")[0], "anonymous: head에 보내는 분 이름 노출")
    check('<p class="sender">민지 드림</p>' in p, "anonymous: 페이지 안 서명은 표시")

    # 3b) 테마 확장 — 테마별 이미지·og:image·기본 제목·날짜 태그 · 모든 테마 자산 존재
    check(all((PAGES_DIR / th_[k]).exists() for th_ in THEMES.values() for k in ("before", "after")),
          "테마 일러스트 파일이 없습니다 (hbd/ 또는 assets/)")
    p = render_page(slug="xm001", to="지수", sender="민지", og_mode="names", theme="xmas", template_html=tpl)
    check(og_title_of(p) == "🎄 지수님, 메리 크리스마스! 민지님이 보낸 선물상자", "xmas og:title 불일치")
    check('<h1 class="title">🎄 메리 크리스마스</h1>' in p, "xmas 기본 제목 불일치")
    check('src="../../assets/xmas_before.png"' in p and 'src="../../assets/xmas_after.png"' in p,
          "xmas 이미지 상대경로 불일치")
    check('content="https://daonlabgift.github.io/assets/xmas_before.png"' in p, "xmas og:image 불일치")
    check('property="og:image:width" content="1024"' in p and 'property="og:image:height" content="1024"' in p,
          "xmas og:image 크기 불일치")
    check('<span class="date-tag">2026 · MERRY CHRISTMAS</span>' in p, "xmas 날짜 태그 불일치")
    check("민지님이 정성껏 준비한 크리스마스 선물이에요." in p, "xmas 기본 편지 불일치")
    p = render_page(slug="pass01", to="지수", sender="민지", og_mode="private", theme="pass", template_html=tpl)
    check(og_title_of(p) == "🎁 도착한 선물이 있어요! · 민지님이 보낸 깜짝 선물상자", "테마 private og:title 불일치")
    check('src="../../assets/pass_before.png"' in p, "pass 이미지 상대경로 불일치")
    check("지수" not in p.split("</head>")[0], "테마 private: head에 받는 분 이름 누출")
    for th_name in THEME_NAMES:
        p = render_page(slug="th0001", to="지수", sender="민지", og_mode="names", theme=th_name, template_html=tpl)
        check(THEMES[th_name]["og_image"] in p and f"../../{THEMES[th_name]['before']}" in p,
              f"{th_name}: 테마 경로 치환 실패")

    # 4) 선물 안내 숨김(--gift "")
    p = render_page(slug="gift00", to="지수", sender="민지", og_mode="names", gift="", template_html=tpl)
    check('class="gift-note"' not in p, "--gift 빈 값인데 gift-note 박스가 남음")

    # 5) 이스케이프 + 커스텀 제목/편지 + {to} 치환
    p = render_page(
        slug="esc001",
        to='<i>지수</i>',
        sender="A&B",
        title="{to}야 축하해",
        message="첫째 줄\n둘째 줄 <b>굵게</b>",
        gift='선물 <img src=x onerror=alert(1)>',
        og_mode="names",
        template_html=tpl,
    )
    check("<i>지수</i>" not in p, "HTML 태그 이스케이프 실패")
    check("&lt;i&gt;지수&lt;/i&gt;야 축하해" in p, "제목 이스케이프·{to} 치환 실패")
    check("첫째 줄<br>\n        둘째 줄 &lt;b&gt;굵게&lt;/b&gt;" in p, "편지 줄바꿈·이스케이프 실패")
    check("A&amp;B 드림" in p, "서명 이스케이프 실패")
    check("&lt;img src=x onerror=alert(1)&gt;" in p, "선물 안내 이스케이프 실패")
    check('content="🎂 &lt;i&gt;지수&lt;/i&gt;님 생일 축하해요! A&amp;B님이 보낸 선물상자"' in p, "OG 제목 이스케이프 실패")

    # 6) 오류 처리
    for bad_kwargs, label in (
        (dict(slug="abc123", to="", sender="민지", og_mode="names"), "names 모드 --to 없음"),
        (dict(slug="ABC!", to="지수", sender="민지", og_mode="names"), "잘못된 slug"),
        (dict(slug="abc123", to="지수", sender="민지", og_mode="unknown"), "잘못된 모드"),
        (dict(slug="abc123", to="지수", sender="민지", og_mode="names", theme="unknown"), "잘못된 테마"),
        (dict(slug="abc123", to="가" * 30, sender="민지", og_mode="names"), "이름 길이 초과"),
    ):
        try:
            render_page(template_html=tpl, **bad_kwargs)
            raise AssertionError(f"오류가 나야 하는데 통과함: {label}")
        except ValueError:
            checked += 1

    # 7) 랜덤 slug + 파일 저장
    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        slug = new_slug(tmp_dir)
        check(len(slug) == SLUG_LEN and re.fullmatch(r"[a-z0-9]{6}", slug) is not None, "랜덤 slug 형식 불일치")
        page = render_page(slug=slug, to="지수", sender="민지", og_mode="names", template_html=tpl)
        path = write_page(slug, page, pages_dir=tmp_dir)
        check(path == tmp_dir / "g" / slug / "index.html" and path.exists(), "파일 저장 경로 불일치")
        try:
            write_page(slug, page, pages_dir=tmp_dir)
            raise AssertionError("중복 slug 덮어쓰기가 막히지 않음")
        except FileExistsError:
            checked += 1
        write_page(slug, page, pages_dir=tmp_dir, force=True)
        check(path.read_text(encoding="utf-8") == page, "--force 덮어쓰기 실패")

    print(f"✅ self-test 통과 — 점검 항목 {checked}개 (3가지 OG 모드 · 테마 {len(THEME_NAMES)}종 · 이스케이프 · 숨김 · 오류처리 · 저장)")


# ─────────────────────────── CLI ───────────────────────────

def build_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(
        description="다온랩 맞춤 선물상자 생성기 — 주문별 g/{slug}/index.html 생성",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=(
            "예)\n"
            "  python3 build_gift.py --to 지수 --from 민지 --og-mode names\n"
            "  python3 build_gift.py --to 지수 --from 민지 --og-mode private --deploy\n"
            "  python3 build_gift.py --self-test\n"
        ),
    )
    ap.add_argument("--to", default="", help="받는 분 이름/호칭 (예: 지수). 카드의 To. 줄에 표시")
    ap.add_argument("--from", dest="sender", default=DEFAULT_FROM, help="보내는 분 이름 (기본: 다온랩). '드림' 자동 표시")
    ap.add_argument("--title", default="", help="카드 큰 제목 (기본: 🎂 생일 축하해요! ✨ · {to}는 받는 분 이름으로 치환)")
    ap.add_argument("--msg", default="", help="편지 본문 (줄바꿈은 실제 줄바꿈 또는 \\n · 기본: 생일 기본 문구)")
    ap.add_argument(
        "--gift",
        default=None,
        help='선물 안내 1줄 (기본: "{from}님이 준비한 깜짝 선물을 함께 보냈어요! 확인해 주세요" · "" 이면 박스 숨김)',
    )
    ap.add_argument(
        "--og-mode",
        choices=OG_MODES,
        default="names",
        help="카톡 미리보기 제목 모드: names(이름 공개형·기본) / private(보내는 분만) / anonymous(이름 모두 숨김)",
    )
    ap.add_argument("--theme", choices=THEME_NAMES, default="birthday",
                    help="선물상자 테마: birthday(기본) / thanks / newyear / love / xmas / pass / sweet / luxury / party")
    ap.add_argument("--slug", default="", help="주문 코드 (미지정 시 소문자+숫자 6자리 랜덤 자동 생성)")
    ap.add_argument("--dry-run", action="store_true", help="파일을 쓰지 않고 결과 미리보기만 출력")
    ap.add_argument("--force", action="store_true", help="같은 slug 폴더가 있어도 덮어쓰기")
    ap.add_argument("--deploy", action="store_true", help="생성 후 git add·commit·push 및 배포 반영 확인")
    ap.add_argument("--self-test", action="store_true", help="템플릿·치환 자체 점검 실행")
    return ap


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)

    if args.self_test:
        self_test()
        return 0

    slug = (args.slug or "").strip().lower() or new_slug()
    try:
        page_html = render_page(
            slug=slug,
            to=args.to,
            sender=args.sender,
            title=args.title,
            message=args.msg,
            gift=args.gift,
            og_mode=args.og_mode,
            theme=args.theme,
        )
    except (ValueError, RuntimeError) as exc:
        print(f"❌ {exc}", file=sys.stderr)
        return 2

    og_title = build_og_title(args.og_mode, clean_line(args.to, MAX_TO, "받는 분"), clean_line(args.sender, MAX_FROM, "보내는 분") or DEFAULT_FROM, args.theme)
    page_url = f"{SITE}/g/{slug}/"
    target = PAGES_DIR / "g" / slug / "index.html"

    print(f"테마 : {args.theme} ({THEMES[args.theme]['label']})")
    print(f"주문 코드 : {slug}")
    print(f"카톡 미리보기 제목 : {og_title}")
    print(f"배포 후 주소 : {page_url}")
    print(f"파일 경로 : {target.relative_to(PAGES_DIR.parent)}")

    if args.dry_run:
        print("(--dry-run: 파일을 쓰지 않았습니다)")
        return 0

    try:
        write_page(slug, page_html, PAGES_DIR, force=args.force)
    except (FileExistsError, OSError) as exc:
        print(f"❌ {exc}", file=sys.stderr)
        return 1
    print("✅ 파일 생성 완료")

    if args.deploy:
        try:
            deploy_page(slug, PAGES_DIR)
        except RuntimeError as exc:
            print(f"❌ 배포 실패: {exc}", file=sys.stderr)
            return 1
        print("✅ git push 완료 — GitHub Pages 반영을 기다립니다…")
        ok = verify_live(slug, og_title)
        return 0 if ok else 3

    print("→ 배포하려면 같은 명령에 --deploy 를 붙이거나, daonlabgift-pages 에서 git add/commit/push 하세요.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
