#!/usr/bin/env python3
"""End-to-end check for the Expo app (mobile/) against its static web export.

Runs the exported single-page app (mobile/dist-web) through the user journeys
(Expo version only; the old WebView wrapper was removed).

Usage:
    cd mobile
    npx expo export --platform web --output-dir dist-web
    cd ..
    pip install playwright
    playwright install chromium
    python tools/validate_expo.py                                   # run checks (~431)
    python tools/validate_expo.py --shots docs/screenshots-expo     # also save screenshots
    python tools/validate_expo.py --port 8770                       # if 8766 is busy

Screenshots go to a temporary folder when --shots is not given.
Set PLAYWRIGHT_BROWSERS_PATH if Playwright's browsers are installed in a custom place.
"""
import argparse
import json
import os
import re
import sys
import tempfile
import threading
import time
import traceback
from datetime import date, timedelta
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
ROOT = os.path.join(REPO, 'mobile', 'dist-web')
CURRICULUM = os.path.join(REPO, 'mobile', 'src', 'data', 'curriculum.json')

OUT = ''
PORT = 8766
BASE = ''
TODAY = date.today()
TODAY_ISO = TODAY.isoformat()
TODAY_MD = f'{TODAY.month}/{TODAY.day}'
WEEKDAYS = '一二三四五六日'


def exam_info(today):
    """Next 國中教育會考: the third Saturday of May; the day after the exam uses next year."""
    def third_sat(year):
        d = date(year, 5, 1)
        d += timedelta(days=(5 - d.weekday()) % 7)  # first Saturday
        return d + timedelta(days=14)               # third Saturday

    exam = third_sat(today.year)
    if today > exam:
        exam = third_sat(today.year + 1)
    return (exam - today).days, f'{exam.month} 月 {exam.day} 日（{WEEKDAYS[exam.weekday()]}）'


EXAM_DAYS, EXAM_TEXT = exam_info(TODAY)


class SpaHandler(SimpleHTTPRequestHandler):
    """Static server with SPA fallback (web.output is "single")."""

    def log_message(self, *args):
        pass

    def do_GET(self):
        path = self.path.split('?')[0]
        full = os.path.join(self.directory, path.lstrip('/'))
        if path != '/' and not os.path.exists(full) and '.' not in os.path.basename(path):
            self.path = '/index.html'
        return super().do_GET()

    def send_head(self):
        try:
            return super().send_head()
        except (BrokenPipeError, ConnectionResetError):
            return None


def start_server(port):
    server = ThreadingHTTPServer(('127.0.0.1', port), partial(SpaHandler, directory=ROOT))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


PASS, FAIL = [], []


def check(name, cond, extra=''):
    if cond:
        PASS.append(name)
        print(f"  ok  {name}")
    else:
        FAIL.append(name)
        print(f"FAIL  {name}  {extra}")


def tid(page, id_):
    return page.locator(f'[data-testid="{id_}"]:visible').last


def img_loaded(page, testid, timeout=5000):
    """True when the RN <Image> inside a testID has decoded (RNW renders a hidden <img>)."""
    sel = f'[data-testid="{testid}"] img'
    try:
        page.wait_for_function(
            "sel => { const el = document.querySelector(sel); return !!el && el.complete && el.naturalWidth > 0; }",
            arg=sel, timeout=timeout,
        )
        return True
    except Exception:
        return False


def bg(page, id_):
    return tid(page, id_).evaluate("e => getComputedStyle(e).backgroundColor")


def section(title):
    print(f"\n=== {title} ===")


def body(page):
    return page.inner_text("body")


def state(page):
    raw = page.evaluate("() => localStorage.getItem('capreview.state.v1')")
    return json.loads(raw) if raw else None


def url(page):
    return page.url.replace(BASE, '/')


def wait(page, ms=350):
    page.wait_for_timeout(ms)


def shot(page, name):
    page.screenshot(path=os.path.join(OUT, name))


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={'width': 480, 'height': 940}, device_scale_factor=2, is_mobile=True, has_touch=True)
        page = ctx.new_page()
        logs = []
        page.on('console', lambda m: logs.append(f"[{m.type}] {m.text}") if m.type in ('error', 'warning') else None)
        sel_reset_by_recovery = False
        page.on('pageerror', lambda e: logs.append(f"[pageerror] {e}"))

        cur = json.load(open(CURRICULUM, encoding='utf-8'))
        qmap = {}
        chmeta = {}
        for subj in cur:
            for vk, chs in subj['volumes'].items():
                for i, ch in enumerate(chs):
                    cid = f"{subj['id']}-{vk}-{i+1}"
                    for qi, q in enumerate(ch['quiz']):
                        qmap[f"{cid}-q{qi+1}"] = q
                    chmeta[cid] = {'npoints': len(ch['points']), 'title': ch['title'], 'vol': vk, 'subj': subj['id']}
        eqmap = {}
        for eq in json.load(open(os.path.join(REPO, 'mobile', 'src', 'data', 'exams.json'), encoding='utf-8'))['questions']:
            eqmap[eq['id']] = eq

        section('Home')
        page.goto(BASE, wait_until='networkidle')
        page.wait_for_timeout(1500)
        check('redirects to /home', url(page) == '/home', url(page))
        t = body(page)
        for s in ['CAPReview', '108 課綱・國中複習', '國中教育會考倒數', '今天也前進一點點', EXAM_TEXT, '每日任務',
                  '今日讀書計畫', '安排今日計畫',
                  '依冊別複習', '繼續', '科目總覽', '我的累積', '已複習 0 / 222 章', '連續學習 0 天', '離線可用']:
            if s == '繼續':
                continue
            check(f'home text: {s}', s in t)
        check(f'home countdown days = {EXAM_DAYS}', str(EXAM_DAYS) in t)
        for lab in ['七上', '七下', '八上', '八下', '九上', '九下']:
            check(f'home volume tile {lab}', f'{lab}\n{lab}' in t)
        st = state(page)
        check('storage initialized on home', st is not None and st['daily']['date'] == TODAY_ISO, str(st and st.get('daily')))
        check('home no console errors', not logs, '; '.join(logs[:3]))
        shot(page, '01-home.png')

        section('Subjects tab')
        tid(page, 'tab-subjects').click()
        wait(page)
        check('tab -> /subjects', url(page) == '/subjects', url(page))
        t = body(page)
        check('subjects heading', '依科目、冊別或章節' in t and '共 9 科・222 章' in t)
        tid(page, 'filter-science').click()
        wait(page)
        t = body(page)
        check('domain filter shows only 3 science subjects', ('生物' in t and '理化' in t and '地球科學' in t) and '國語文' not in t)
        shot(page, '02b-subjects-filter.png')
        tid(page, 'filter-all').click()
        wait(page)
        t = body(page)
        check('domain filter all restores 9', '國語文' in t and '英語文' in t and '數學' in t)
        shot(page, '02-subjects.png')

        section('Subject -> chapter')
        page.get_by_role('button', name='國語文').first.click()
        wait(page, 500)
        check('subject route', url(page) == '/subject/chinese', url(page))
        t = body(page)
        check('subject page content', '國語文' in t and '章節數' in t and '測驗本科' in t and '開始複習' in t)
        check('subject has 30 chapters listed', page.get_by_text('記敘文閱讀：人、事、景的細節').count() >= 1)
        shot(page, '03-subject.png')

        # bookmark first chapter from the list row
        first_row_bookmark = page.get_by_label('加入收藏').first
        first_row_bookmark.click()
        wait(page, 200)
        check('bookmark toast from list', '已加入收藏' in body(page))
        st = state(page)
        check('bookmark stored', list(st['bookmarks'].keys()) == ['chinese-7-1-1'], str(list(st['bookmarks'].keys())))
        # open first chapter
        page.get_by_role('button', name='記敘文閱讀：人、事、景的細節').click()
        wait(page, 500)
        check('chapter route', url(page) == '/chapter/chinese-7-1-1', url(page))
        t = body(page)
        for s in ['本章摘要', '重點整理', f"{chmeta['chinese-7-1-1']['npoints']} 個重點", '解題與提醒', '解題技巧', '常見陷阱', '關鍵字', '測驗本章（4 題）', '下一章']:
            check(f'chapter text: {s}', s in t)
        st = state(page)
        check('visit recorded (studied/lastChapter/daily.read)', 'chinese-7-1-1' in st['studied'] and st['lastChapter'] == 'chinese-7-1-1' and st['daily']['read'] == 1)
        check('visit streak', st['streak']['current'] == 1 and st['streak']['lastDay'] == TODAY_ISO, str(st['streak']))
        shot(page, '04-chapter.png')

        tid(page, 'bookmark-chapter').click()
        wait(page, 200)
        check('bookmark removed toast', '已移除收藏' in body(page))
        check('bookmark removed stored', 'chinese-7-1-1' not in state(page)['bookmarks'])
        tid(page, 'bookmark-chapter').click()
        wait(page, 200)
        check('bookmark re-added', 'chinese-7-1-1' in state(page)['bookmarks'])

        tid(page, 'next-chapter').click()
        wait(page, 500)
        check('next chapter route', url(page) == '/chapter/chinese-7-1-2', url(page))
        check('second chapter visit', state(page)['daily']['read'] == 2 and 'chinese-7-1-2' in state(page)['studied'])
        tid(page, 'topbar-back').click()
        wait(page, 500)
        check('topbar back -> chapter 1', url(page) == '/chapter/chinese-7-1-1', url(page))

        # tab switch resets the stack and home reflects progress
        tid(page, 'tab-home').click()
        wait(page, 500)
        check('tab -> /home', url(page) == '/home', url(page))
        t = body(page)
        check('home shows studied 2 / 222', '已複習 2 / 222 章' in t, t[:400])
        check('home continue card shows last visited chapter', '繼續複習' in t and chmeta['chinese-7-1-2']['title'] in t)
        page.reload(wait_until='networkidle')
        page.wait_for_timeout(1200)
        check('reload keeps /home and progress', url(page) == '/home' and '已複習 2 / 222 章' in body(page), url(page))
        shot(page, '01b-home-progress.png')

        section('Practice quiz via chapter')
        page.goto(BASE + 'chapter/chinese-7-1-1', wait_until='networkidle')
        page.wait_for_timeout(1200)
        check('deep link chapter works', url(page) == '/chapter/chinese-7-1-1', url(page))
        tid(page, 'start-chapter-quiz').click()
        wait(page, 600)
        check('chapter quiz route', url(page) == '/quiz/run' and '練習模式' in body(page), url(page))
        t = body(page)
        check('run meta', '1 / 4' in t and '請選擇一個你認為最正確的答案' in t and '作答後會立即記錄' in t and '答錯的題目自動加入錯題本' in t)
        st = state(page)
        sess = st['session']
        check('session created explicit 4 questions', sess and len(sess['items']) == 4 and sess['mode'] == 'practice' and sess['scopeLabel'] == '國語文・七上・記敘文閱讀：人、事、景的細節', str(sess and sess['scopeLabel']))
        check('session order is a permutation', all(sorted(it['order']) == [0, 1, 2, 3] for it in sess['items']))

        # first question: answer wrong on purpose
        q1 = page.evaluate("""() => {
            const s = JSON.parse(localStorage.getItem('capreview.state.v1')).session;
            return s.items[0];
        }""")
        # quiz data from page bundle is not global; derive answer by clicking each option? Use localStorage only has ids.
        # Instead: read the question and options from DOM, then use the data imported by module? Simpler: try options until feedback.
        # We know data: load curriculum.json in python for answers.
        qa = qmap[q1['quizId']]
        correct_disp = q1['order'].index(qa['answer'])
        wrong_disp = (correct_disp + 1) % 4
        check('4 options rendered', all(tid(page, f'opt-{d}').count() == 1 for d in range(4)))
        check('option letters A-D follow display order', all(tid(page, f'opt-{d}').inner_text().startswith('ABCD'[d]) for d in range(4)))
        tid(page, f'opt-{wrong_disp}').click()
        wait(page, 300)
        t = body(page)
        check('practice wrong feedback', f"答錯了，正確答案是 {'ABCD'[correct_disp]}。" in t and '解析：' in t and '答對了' not in t, t[:500])
        check('practice wrong next button', '下一題' in t)
        st = state(page)
        it0 = st['session']['items'][0]
        check('practice records wrong immediately', it0['recorded'] and it0['correct'] is False and it0['chosen'] == q1['order'][wrong_disp])
        check('practice wrong in wrongbook', q1['quizId'] in st['wrong'] and st['wrong'][q1['quizId']]['chosen'] == q1['order'][wrong_disp] and st['wrong'][q1['quizId']]['wrongCount'] == 1)
        check('daily answered 1', st['daily']['answered'] == 1)
        shot(page, '06-quiz-wrong.png')
        # clicking another option after answering must not change anything
        tid(page, f'opt-{correct_disp}').click(force=True)
        wait(page, 200)
        st2 = state(page)
        check('practice answer locked after first pick', st2['session']['items'][0]['chosen'] == it0['chosen'] and st2['daily']['answered'] == 1)
        tid(page, 'next-question').click()
        wait(page, 400)
        t = body(page)
        check('second question shown', '2 / 4' in t and '請選擇一個你認為最正確的答案' in t, t[:300])
        q2 = state(page)['session']['items'][1]
        qb = qmap[q2['quizId']]
        cb = q2['order'].index(qb['answer'])
        tid(page, f'opt-{cb}').click()
        wait(page, 300)
        t = body(page)
        check('practice correct feedback', '答對了！' in t and '解析：' in t and '答錯了' not in t)
        st = state(page)
        check('practice daily answered 2', st['daily']['answered'] == 2)
        check('chapter partial stats after q2', st['qstats'][q1['quizId']]['ok'] is False and st['qstats'][q2['quizId']]['ok'] is True)
        shot(page, '05-quiz-feedback.png')
        # questions 3 and 4: answer correctly to finish the four-question chapter quiz
        for expected in ('3 / 4', '4 / 4'):
            tid(page, 'next-question').click()
            wait(page, 400)
            check(f'question {expected} shown', expected in body(page), body(page)[:200])
            it = state(page)['session']['items'][int(expected[0]) - 1]
            qq = qmap[it['quizId']]
            tid(page, f"opt-{it['order'].index(qq['answer'])}").click()
            wait(page, 300)
        t = body(page)
        check('last question button says 看結果', '看結果' in t and '下一題' not in t)
        tid(page, 'next-question').click()
        wait(page, 600)
        check('result route', url(page).startswith('/result/r'), url(page))
        st = state(page)
        rec_id = st['session']['recordId']
        check('result is current route id', url(page) == f'/result/{rec_id}', url(page))
        t = body(page)
        check('result 75% hero', '75' in t and '正確率' in t and '很不錯，再針對錯題補強就更好。' in t)
        check('result meta', f'國語文・七上・記敘文閱讀：人、事、景的細節・練習模式・{TODAY_MD}' in t, t[:300])
        check('result stats', '3 / 4' in t and '答對題數' in t and '作答時間' in t and '答錯或未答' in t)
        check('result wrong review', '錯題檢視' in t and '1 題' in t and '你的答案：' in t and '正確答案：' in t and '答錯的題目已加入錯題本，之後答對會自動移除。' in t)
        check('result history record', len(st['history']) == 1 and st['history'][0]['id'] == rec_id and st['history'][0]['correct'] == 3 and st['history'][0]['total'] == 4 and len(st['history'][0]['wrong']) == 1)
        check('result daily tasks: read+quiz done, answer 4/5', st['daily']['read'] == 2 and st['daily']['quizzes'] == 1 and st['daily']['answered'] == 4)
        check('session finished with recordId', st['session']['finished'] is True and st['session']['recordId'] == rec_id)
        shot(page, '07-result.png')

        section('Retry from result re-draws from the recorded range; get both correct')
        tid(page, 'retry-record').click()
        wait(page, 600)
        check('retry starts new run', url(page) == '/quiz/run' and '練習模式' in body(page), url(page))
        st = state(page)
        check('retry session has same scope/mode', st['session']['mode'] == 'practice' and st['session']['scopeLabel'] == '國語文・七上・記敘文閱讀：人、事、景的細節' and not st['session']['finished'])
        wrong_before = st['daily']['fixed']
        for i in range(4):
            it = state(page)['session']['items'][i]
            q = qmap[it['quizId']]
            cd = it['order'].index(q['answer'])
            tid(page, f'opt-{cd}').click()
            wait(page, 250)
            tid(page, 'next-question').click()
            wait(page, 500)
        check('second result reached', url(page).startswith('/result/r'), url(page))
        t = body(page)
        check('100% result content', '100' in t and '太厲害了，觀念很扎實！' in t and '全部答對' in t and '這回全對，太棒了！' in t and '錯題檢視' not in t)
        st = state(page)
        # Like the original app, retrying a chapter quiz re-draws from the recorded
        # volume+subject range (七上國文), so the previous wrong question stays put
        # until it is answered correctly again (e.g. through 錯題複習 below).
        check('retry range draws from 七上國文', st['history'][0]['vols'] == ['7-1'] and st['history'][0]['subjectIds'] == ['chinese'] and st['history'][0]['scopeLabel'] == '國語文・七上・記敘文閱讀：人、事、景的細節')
        retried = [it['quizId'] for it in st['session']['items']]
        check('retry answered every drawn question correctly', all(st['qstats'][qid]['ok'] for qid in retried) and st['history'][0]['correct'] == 4, str(retried))
        if q1['quizId'] in retried:
            check('original wrong cleared because the redraw included and re-answered it', q1['quizId'] not in st['wrong'] and st['daily']['fixed'] == wrong_before + 1, f"fixed {wrong_before} -> {st['daily']['fixed']} wrong={list(st['wrong'].keys())}")
        else:
            check('original wrong still pending when the redraw did not include it', q1['quizId'] in st['wrong'] and st['daily']['fixed'] == wrong_before, f"fixed {wrong_before} -> {st['daily']['fixed']} wrong={list(st['wrong'].keys())}")
        check('second history record added', len(st['history']) == 2 and st['history'][0]['correct'] == 4)
        shot(page, '07b-result-perfect.png')

        # browser back from the retried result goes to the previous result, because
        # each run entry is replaced by its result and retry pushes a new run.
        page.go_back()
        wait(page, 600)
        check('browser back from retried result -> previous result', url(page) == f'/result/{rec_id}' and '75' in body(page), url(page))
        page.get_by_text('換個範圍', exact=True).click()
        wait(page, 600)
        check('換個範圍 -> /quiz setup', url(page) == '/quiz', url(page))

        section('Quiz setup & mock mode')
        t = body(page)
        for s in ['選範圍、選模式', '作答模式', '練習模式', '模擬模式', '冊別', '科目', '題數', '所選範圍', '全冊別・全科目', '題庫共 888 題', '本次抽取 10 題', '開始測驗']:
            check(f'setup text: {s}', s in t)
        check('no resume card when finished', tid(page, 'continue-quiz').count() == 0)
        check('mode practice active', bg(page, 'mode-practice') == 'rgb(255, 255, 255)' and bg(page, 'mode-mock') == 'rgba(0, 0, 0, 0)', bg(page, 'mode-practice') + ' / ' + bg(page, 'mode-mock'))
        tid(page, 'mode-mock').click()
        wait(page, 200)
        t = body(page)
        check('mock mode note', '模擬模式：全部答完交卷後才看答案與分數，適合考前自我檢測。' in t)
        check('mock selected', bg(page, 'mode-mock') == 'rgb(255, 255, 255)' and bg(page, 'mode-practice') == 'rgba(0, 0, 0, 0)', bg(page, 'mode-mock') + ' / ' + bg(page, 'mode-practice'))
        shot(page, '08-quiz-setup.png')

        tid(page, 'quiz-vol-9-2').click()
        wait(page, 200)
        t = body(page)
        check('volume single select', '九下' in t and '已選 1 個' in t)
        check('all-vols chip no longer active', bg(page, 'all-vols') == 'rgb(255, 255, 255)' and bg(page, 'quiz-vol-9-2') == 'rgb(22, 78, 74)')
        tid(page, 'quiz-subj-math').click()
        wait(page, 200)
        t = body(page)
        check('subject single select', '已選 1 科' in t and '全科目' not in t.split('所選範圍')[1])
        check('scope summary 九下・數學 with 12 pool', '九下・數學' in t and '題庫共 12 題' in t and '本次抽取 10 題' in t, t[t.find('所選範圍'):t.find('所選範圍')+120])
        # count chips: 5 and 10 enabled, 15/20 disabled
        for n, dis in [(5, False), (10, False), (15, True), (20, True)]:
            el = tid(page, f'count-{n}')
            check(f'count {n} disabled={dis}', (el.get_attribute('aria-disabled') == 'true') == dis)
        # try clicking disabled 15 -> no change
        tid(page, 'count-15').click(force=True)
        wait(page, 200)
        check('disabled count 15 ignored', '本次抽取 10 題' in body(page), body(page)[body(page).find('所選範圍'):body(page).find('所選範圍')+100])
        tid(page, 'count-5').click()
        wait(page, 200)
        check('count 5 selected', bg(page, 'count-5') == 'rgb(22, 78, 74)' and '本次抽取 5 題' in body(page), bg(page, 'count-5'))

        tid(page, 'start-quiz').click()
        wait(page, 600)
        check('mock run route with from=quiz', '/quiz/run' in url(page) and 'from=quiz' in url(page), url(page))
        t = body(page)
        check('mock run texts', '模擬模式' in t and '1 / 5' in t and '模擬模式：交卷後才會顯示對錯與解析，可安心作答。' in t and '尚未交卷前不顯示答案' in t)
        check('timer visible', tid(page, 'run-timer').count() == 1 and ':' in tid(page, 'run-timer').inner_text())
        t1 = tid(page, 'run-timer').inner_text()
        page.wait_for_timeout(1600)
        t2 = tid(page, 'run-timer').inner_text()
        check('timer ticks', t1 != t2, f"{t1} -> {t2}")
        st = state(page)
        sess = st['session']
        check('mock session 5 items, scope 九下・數學', len(sess['items']) == 5 and sess['mode'] == 'mock' and sess['scopeLabel'] == '九下・數學' and sess['count'] == 5)
        wrong_before = dict(st['wrong'])
        mock_wrong_qids = []
        for i in range(5):
            it = state(page)['session']['items'][i]
            q = qmap[it['quizId']]
            cd = it['order'].index(q['answer'])
            pick_disp = cd if i != 3 else (cd + 1) % 4
            if i == 3:
                mock_wrong_qids.append(it['quizId'])
            tid(page, f'opt-{pick_disp}').click()
            wait(page, 250)
            t = body(page)
            if i == 0:
                # selected option: no feedback, no explanation; next button enabled
                check('mock pick shows no feedback', '答對了' not in t and '答錯了' not in t and '解析：' not in t)
                check('mock next enabled after pick', tid(page, 'next-question').get_attribute('aria-disabled') != 'true')
                shot(page, '09-mock-question.png')
            st = state(page)
            check(f'mock q{i+1}: not recorded before submit', st['session']['items'][i]['chosen'] == it['order'][pick_disp] and st['session']['items'][i]['recorded'] is False)
            check(f'mock q{i+1}: wrongbook untouched', st['wrong'] == wrong_before)
            check(f'mock q{i+1}: daily.answered unchanged', st['daily']['answered'] == 8, str(st['daily']['answered']))
            if i == 3:
                shot(page, '09b-mock-selected.png')
            if i < 4:
                check(f'mock q{i+1}: button says 下一題', '下一題' in tid(page, 'next-question').inner_text())
            else:
                check('mock last button says 交卷並看結果', '交卷並看結果' in tid(page, 'next-question').inner_text())
            tid(page, 'next-question').click()
            wait(page, 500)
            if i < 4:
                check(f'mock advanced to q{i+2}', f'{i+2} / 5' in body(page), body(page)[:200])
            else:
                check('mock submitted -> result', url(page).startswith('/result/r'), url(page))
        st = state(page)
        t = body(page)
        check('mock result 80%', '80' in t and '很不錯，再針對錯題補強就更好。' in t and '九下・數學・模擬模式' in t)
        check('mock result stats 4/5 and one wrong', '4 / 5' in t and '錯題檢視' in t and '1 題' in t and '1 題' in t)
        check('mock history record', len(st['history']) == 3 and st['history'][0]['mode'] == 'mock' and st['history'][0]['correct'] == 4 and st['history'][0]['total'] == 5 and len(st['history'][0]['wrong']) == 1)
        check('mock wrong answer in wrongbook', mock_wrong_qids[0] in st['wrong'])
        check('mock daily answered +5 on submit (all five answered questions recorded)', st['daily']['answered'] == 13, str(st['daily']))
        check('mock daily quizzes 3', st['daily']['quizzes'] == 3)
        shot(page, '07c-result-mock.png')

        section('Unfinished quiz resume')
        page.go_back()
        wait(page, 600)
        check('back to /quiz after mock', url(page) == '/quiz', url(page))
        t = body(page)
        check('quiz setup remembers mock selection', '九下・數學' in t and '本次抽取 5 題' in t)
        tid(page, 'start-quiz').click()
        wait(page, 600)
        check('new mock run', '/quiz/run' in url(page), url(page))
        it = state(page)['session']['items'][0]
        q = qmap[it['quizId']]
        cd = it['order'].index(q['answer'])
        tid(page, f'opt-{cd}').click()
        wait(page, 250)
        tid(page, 'next-question').click()
        wait(page, 400)
        check('advanced to 2 / 5', '2 / 5' in body(page))
        # topbar back from run (from=quiz) -> /quiz, unfinished session stays
        tid(page, 'topbar-back').click()
        wait(page, 600)
        check('topbar back from run -> /quiz', url(page) == '/quiz', url(page))
        t = body(page)
        check('resume card visible', tid(page, 'continue-quiz').count() == 1 and '上次測驗還沒完成' in t and '已作答 1 / 5 題・點此繼續' in t and '九下・數學・模擬模式' in t)
        shot(page, '08b-quiz-resume.png')
        tid(page, 'continue-quiz').click()
        wait(page, 600)
        check('resume opens run at q2', '/quiz/run' in url(page) and '2 / 5' in body(page), url(page) + ' ' + body(page)[:200])
        st = state(page)
        check('resumed session keeps first answer', st['session']['items'][0]['chosen'] is not None and st['session']['index'] == 1)

        # leave this one unfinished? finish it quickly using correct answers for remaining 4
        for i in range(1, 5):
            it = state(page)['session']['items'][i]
            q = qmap[it['quizId']]
            cd = it['order'].index(q['answer'])
            tid(page, f'opt-{cd}').click()
            wait(page, 200)
            tid(page, 'next-question').click()
            wait(page, 500)
        check('resumed quiz finishes on result', url(page).startswith('/result/r'), url(page))
        t = body(page)
        check('resumed quiz all 5 correct', '100' in t and '全部答對' in t, t[:300])
        st = state(page)
        check('history has 4 records now', len(st['history']) == 4 and st['history'][0]['scopeLabel'] == '九下・數學')

        section('Wrongbook (non-empty, auto clear + manual remove)')
        tid(page, 'tab-me').click()
        wait(page, 500)
        check('tab -> /me', url(page) == '/me', url(page))
        t = body(page)
        for s in ['我的學習', '國中會考生', '累計答對率', '測驗回數', '精熟章節', '今日任務', '最近測驗', '學習工具', '錯題本', '收藏章節', '搜尋重點', '課綱說明與資料範圍', '重設學習資料', 'CAPReview v1.5.1・題庫首次下載後可離線使用']:
            check(f'me text: {s}', s in t)
        st = state(page)
        check('me stats numbers', '累計答對率' in t and '精熟章節 4' not in t and f"{len(st['history'])}" in t)
        check('me history rows', page.locator('[data-testid^="history-"]').count() == 4)
        shot(page, '12-me.png')

        tid(page, 'menu-wrongbook').click()
        wait(page, 500)
        check('wrongbook route', url(page) == '/wrongbook', url(page))
        t = body(page)
        st = state(page)
        wcount = len(st['wrong'])
        if wcount == 0:
            # Earlier random redraws (retry / resumed mock) happened to include every pending wrong
            # question and answered it correctly, which auto-cleared the wrongbook. Create a fresh
            # wrong answer on purpose so the wrongbook flow can be tested deterministically.
            sel_reset_by_recovery = True
            page.goto(BASE + 'chapter/chinese-7-1-3', wait_until='networkidle')
            page.wait_for_timeout(1200)
            tid(page, 'start-chapter-quiz').click()
            wait(page, 600)
            quiz_n = len(state(page)['session']['items'])
            for qi in range(quiz_n):
                it = state(page)['session']['items'][qi]
                q = qmap[it['quizId']]
                cd = it['order'].index(q['answer'])
                pick = (cd + 1) % 4 if qi == 0 else cd
                tid(page, f'opt-{pick}').click()
                wait(page, 250)
                tid(page, 'next-question').click()
                wait(page, 600)
            st = state(page)
            check('setup: intentional wrong for wrongbook section', url(page).startswith('/result/r') and len(st['wrong']) == 1, url(page) + ' ' + str(list(st['wrong'].keys())))
            tid(page, 'tab-me').click()
            wait(page, 500)
            tid(page, 'menu-wrongbook').click()
            wait(page, 500)
            t = body(page)
            check('wrongbook route (after setup quiz)', url(page) == '/wrongbook', url(page))
            st = state(page)
            wcount = len(st['wrong'])
        # 1 or 2 pending: the retry quiz re-draws from 七上國文 and may already have re-answered the first wrong question correctly
        check('wrongbook has all pending items', 1 <= wcount <= 2 and f'共 {wcount} 題待訂正' in t and f'開始複習錯題（{wcount} 題）' in t, f"wcount={wcount} {t[:200]}")
        check('wrongbook cards hide answers by default', '答錯 1 次' in t and '點一下查看選項、答案與解析' in t and '✓ 正確答案' not in t and '✗ 你的答案' not in t and '正確答案：' not in t and '解析：' not in t and '看章節重點' in t and '已訂正，移除' in t, t[:600])
        shot(page, '10-wrongbook.png')
        wrong_ids = list(st['wrong'].keys())
        tid(page, f'wrong-reveal-{wrong_ids[0]}').click()
        wait(page, 300)
        t_revealed = body(page)
        check('wrongbook card reveals answer and explanation after tap', '正確答案' in t_revealed and '你的答案' in t_revealed and '解析：' in t_revealed and '收合答案與解析' in t_revealed, t_revealed[:600])
        fixed_before = st['daily']['fixed']
        # start wrong review: all pending questions, answer each correctly -> result, wrongbook auto-clears
        tid(page, 'start-wrong-quiz').click()
        wait(page, 600)
        st = state(page)
        first_wrong_id = st['session']['items'][0]['quizId'] if st['session'] else wrong_ids[0]
        wq_ch = first_wrong_id.rsplit('-q', 1)[0]
        check('wrong quiz run', url(page) == '/quiz/run' and f'1 / {wcount}' in body(page) and chmeta[wq_ch]['title'] in body(page), url(page) + ' ' + body(page)[:160])
        check('wrong quiz session', st['session']['scopeLabel'] == '錯題複習' and len(st['session']['items']) == wcount and set(it['quizId'] for it in st['session']['items']) == set(wrong_ids))
        for i in range(wcount):
            sti = state(page)
            it = sti['session']['items'][i]
            q = qmap[it['quizId']]
            tid(page, f"opt-{it['order'].index(q['answer'])}").click()
            wait(page, 250)
            if i == 0:
                check('wrong quiz feedback', '答對了！' in body(page))
            tid(page, 'next-question').click()
            wait(page, 600)
        check('wrong quiz result', url(page).startswith('/result/r') and '100' in body(page), url(page))
        st = state(page)
        check('wrongbook auto-cleared after correct answers', st['wrong'] == {} and st['daily']['fixed'] == fixed_before + wcount, f"{st['wrong']} fixed {fixed_before}->{st['daily']['fixed']}")

        # tabs reset the stack: from the result page the quiz tab goes to /quiz root
        tid(page, 'tab-quiz').click()
        wait(page, 500)
        check('quiz tab from result goes to /quiz root', url(page) == '/quiz', url(page))
        tid(page, 'tab-me').click()
        wait(page, 500)
        tid(page, 'menu-wrongbook').click()
        wait(page, 500)
        t = body(page)
        check('wrongbook empty state', '錯題本是空的' in t and '去測驗練練看' in t, t[:300])
        shot(page, '10b-wrongbook-empty.png')
        page.get_by_text('去測驗練練看').click()
        wait(page, 500)
        check('empty wrongbook CTA -> /quiz', url(page) == '/quiz', url(page))

        section('Search')
        tid(page, 'tab-me').click()
        wait(page, 400)
        tid(page, 'menu-search').click()
        wait(page, 500)
        check('search route', url(page) == '/search', url(page))
        t = body(page)
        check('search prompt', '想找什麼重點？' in t and '輸入章節名稱、專有名詞或關鍵字' in t)
        for sug in ['絕對值', '文言文', '現在完成式', '板塊', '酸鹼', '公民參與', '程式設計', '體適能', '會考']:
            check(f'suggestion chip {sug}', tid(page, f'suggest-{sug}').count() == 1)
        shot(page, '11b-search-prompt.png')
        tid(page, 'suggest-絕對值').click()
        wait(page, 300)
        t = body(page)
        check('search results count line', '找到' in t and '個相關章節' in t and '想找什麼重點？' not in t, t[:200])
        check('search input has suggestion', tid(page, 'search-input').input_value() == '絕對值')
        n_results = page.locator('[data-testid^="search-result-"]').count()
        check('search results listed', n_results > 0 and f'找到 {n_results} 個相關章節' in t, f"{n_results} :: {t[:120]}")
        hl = page.locator('[data-testid^="search-result-"] span', has_text='絕對值').count()
        check('search highlight spans present', hl > 0, str(hl))
        # gold background on at least one highlight span
        gold = page.evaluate("""() => Array.from(document.querySelectorAll('[data-testid^="search-result-"] span')).filter(e => getComputedStyle(e).backgroundColor === 'rgb(242, 193, 78)').length""")
        check('highlight uses gold background', gold > 0, str(gold))
        shot(page, '11-search.png')

        tid(page, 'search-input').fill('庚子後新政')
        wait(page, 300)
        t = body(page)
        check('search finds chapter details text', '清末變局與社會文化的變遷' in t, t[:300])
        tid(page, 'search-input').fill('清末三大改革對照表')
        wait(page, 300)
        t = body(page)
        check('search finds comparison table text', '清末變局與社會文化的變遷' in t, t[:300])
        tid(page, 'search-input').fill('絕對值 數線')
        wait(page, 400)
        t = body(page)
        n_multi = page.locator('[data-testid^="search-result-"]').count()
        check('AND search narrows results', n_multi > 0 and n_multi <= n_results and f'找到 {n_multi} 個相關章節' in t, f"{n_results} -> {n_multi} :: {t[:160]}")
        shot(page, '11c-search-and.png')

        # open first result, then go back: query preserved
        first_id = page.locator('[data-testid^="search-result-"]').first.get_attribute('data-testid').replace('search-result-', '')
        page.locator('[data-testid^="search-result-"]').first.click()
        wait(page, 500)
        check('search result opens chapter', url(page) == f'/chapter/{first_id}', url(page))
        tid(page, 'topbar-back').click()
        wait(page, 500)
        check('back to search keeps query', url(page) == '/search' and tid(page, 'search-input').input_value() == '絕對值 數線', url(page))

        tid(page, 'search-input').fill('xyzzy不存在')
        wait(page, 400)
        t = body(page)
        check('search empty state', '找不到「xyzzy不存在」相關章節' in t and '換個更短或更常見的關鍵字' in t, t[:200])
        tid(page, 'clear-search').click()
        wait(page, 300)
        t = body(page)
        check('clear search restores prompt', '想找什麼重點？' in t and tid(page, 'search-input').input_value() == '')

        section('Bookmarks & About')
        tid(page, 'tab-me').click()
        wait(page, 500)
        tid(page, 'menu-bookmarks').click()
        wait(page, 500)
        check('bookmarks route', url(page) == '/bookmarks', url(page))
        t = body(page)
        check('bookmarks list', '共 1 章・點書籤可移除收藏' in t and '記敘文閱讀：人、事、景的細節' in t and '七上' in t, t[:200])
        shot(page, '11d-bookmarks.png')
        page.get_by_role('button', name='記敘文閱讀：人、事、景的細節').click()
        wait(page, 500)
        check('bookmark row opens chapter', url(page) == '/chapter/chinese-7-1-1', url(page))
        tid(page, 'topbar-back').click()
        wait(page, 500)
        check('back to bookmarks', url(page) == '/bookmarks', url(page))
        page.get_by_label('移除收藏').first.click()
        wait(page, 300)
        t = body(page)
        check('bookmark removed from bookmarks page -> empty state', '已移除收藏' in t and '還沒有收藏章節' in t and '去挑章節' in t, t[:200])
        shot(page, '11e-bookmarks-empty.png')
        page.get_by_text('去挑章節').click()
        wait(page, 500)
        check('empty bookmarks CTA -> /subjects', url(page) == '/subjects', url(page))
        tid(page, 'tab-me').click()
        wait(page, 400)

        tid(page, 'menu-about').click()
        wait(page, 500)
        check('about route', url(page) == '/about', url(page))
        t = body(page)
        for s in ['課綱說明', '收錄範圍', '9 科', '222 章', '888 題', '科目與章節數', '章節順序怎麼來', '未納入的內容', '怎麼用最有效', '隱私與離線使用', '重要提醒', 'CAPReview v1.5.1・臺灣 108 課綱國中複習']:
            check(f'about text: {s}', s in t)
        check('about has no localStorage wording', 'localStorage' not in t)
        shot(page, '13-about.png')
        # About uses its own large hero (like the original) and has no top bar;
        # leaving is via the tab bar or the system/browser back action.
        check('about has no top bar', tid(page, 'topbar-back').count() == 0)
        page.go_back()
        wait(page, 500)
        check('browser back from about -> /me', url(page) == '/me', url(page))

        section('Home masteries and cumulative tiles')
        tid(page, 'tab-home').click()
        wait(page, 500)
        t = body(page)
        st = state(page)
        exp_studied = len(st['studied'])
        check('home studied count matches visited chapters', exp_studied >= 3 and f'已複習 {exp_studied} / 222 章' in t, f"studied={exp_studied} :: " + t[:300])
        # one chapter (7-1-1) fully correct now => mastered 1
        mastered = page.get_by_text('精熟章節').count()
        check('home mastered tile present', mastered >= 1)
        # go subjects page: card for chinese shows progress
        tid(page, 'tab-subjects').click()
        wait(page, 500)
        t = body(page)
        ch_ids = [cid for cid in chmeta if chmeta[cid]['subj'] == 'chinese']
        mastery_sum = 0
        for cid in ch_ids:
            seen = [st['qstats'].get(f'{cid}-q{n}') for n in (1, 2, 3, 4)]
            present = [x for x in seen if x is not None]
            if present:
                mastery_sum += round(sum(1 for x in present if x['ok']) / 4 * 100)
        exp_m = round(mastery_sum / len(ch_ids))
        exp_st = sum(1 for cid in ch_ids if cid in st['studied'])
        check('subjects page shows studied/mastery text', exp_st >= 2 and f'{exp_st}/30 章・精熟 {exp_m}%' in t, f"expected {exp_st}/30 章・精熟 {exp_m}% :: " + (t[t.find('國語文')-10:t.find('國語文')+120] if '國語文' in t else t[:200]))

        section('Volume page & volume quiz')
        tid(page, 'tab-home').click()
        wait(page, 400)
        page.get_by_role('button', name='七上複習').click()
        wait(page, 500)
        check('volume route', url(page) == '/volume/7-1', url(page))
        t = body(page)
        vol_studied = sum(1 for cid in st['studied'] if chmeta[cid]['vol'] == '7-1')
        for s in ['七上複習', '七上 共同複習', f'共 37 章・已複習 {vol_studied} 章', '國語文', '英語文', '測驗七上全部科目（10 題）']:
            check(f'volume text: {s}', s in t, t[:300])
        shot(page, '02c-volume.png')
        tid(page, 'vol-chip-8-1').click()
        wait(page, 500)
        check('volume chip switches to 8-1', url(page) == '/volume/8-1' and '八上複習' in body(page), url(page))
        tid(page, 'topbar-back').click()
        wait(page, 500)
        check('back returns to 7-1 volume', url(page) == '/volume/7-1', url(page))
        tid(page, 'start-volume-quiz').click()
        wait(page, 600)
        t = body(page)
        check('volume quiz run', url(page) == '/quiz/run' and '練習模式' in t and '1 / 10' in t, url(page) + ' ' + t[:200])
        st = state(page)
        check('volume quiz session', st['session']['scopeLabel'] == '七上・全科目' and len(st['session']['items']) == 10 and st['session']['vols'] == ['7-1'] and st['session']['subjectIds'] == [])
        # leave run unfinished via topbar back: since not from quiz, replace -> /quiz
        tid(page, 'topbar-back').click()
        wait(page, 600)
        check('run back without from=quiz -> /quiz', url(page) == '/quiz', url(page))
        check('unfinished volume quiz appears as resume card', tid(page, 'continue-quiz').count() == 1 and '已作答 0 / 10 題' in body(page))

        if sel_reset_by_recovery:
            # The recovery path above used page.goto (full reload), which resets the
            # in-memory quiz setup selection; restore mock / 9-2 / math / 5 via the UI.
            tid(page, 'mode-mock').click()
            wait(page, 150)
            tid(page, 'quiz-vol-9-2').click()
            wait(page, 150)
            tid(page, 'quiz-subj-math').click()
            wait(page, 150)
            tid(page, 'count-5').click()
            wait(page, 200)
        # quiz setup: all volumes / all subjects state (quizSel) still mock/9-2/math? It kept previous selection.
        # Now click all-vols then all-subjs to reset: all -> single -> ... check toggles via UI
        tid(page, 'tab-quiz').click()
        wait(page, 500)
        t = body(page)
        check('quiz tab does not reset selection', '九下・數學' in t and '本次抽取 5 題' in t, t[t.find('所選範圍'):t.find('所選範圍')+120])
        # click 9-2 (only selected) -> deselect -> all restored
        tid(page, 'quiz-vol-9-2').click()
        wait(page, 250)
        t = body(page)
        check('deselecting last volume restores 全部', '已選 全部' in t and '全冊別・' in t)
        tid(page, 'quiz-subj-math').click()
        wait(page, 250)
        t = body(page)
        check('deselecting last subject restores 全部 9 科', '已選 全部 9 科' in t and '全冊別・全科目' in t and '題庫共 888 題' in t)
        # filter combination with zero pool: 9-2 + biology = 0
        tid(page, 'quiz-vol-9-2').click()
        wait(page, 200)
        tid(page, 'quiz-subj-biology').click()
        wait(page, 250)
        t = body(page)
        check('zero-available scope', '題庫共 0 題' in t and '本次抽取 0 題' in t and '請先選擇範圍' in t, t[-400:])
        check('start disabled with zero scope', tid(page, 'start-quiz').get_attribute('aria-disabled') == 'true')
        shot(page, '08c-quiz-empty.png')

        section('Reset flow')
        tid(page, 'tab-me').click()
        wait(page, 500)
        tid(page, 'reset-data').click()
        wait(page, 500)
        t = body(page)
        check('reset overlay shown', '重設學習資料？' in t and '這會清除已複習章節' in t and '先不要' in t and '確認重設' in t)
        shot(page, '14-reset.png')
        tid(page, 'reset-cancel').click()
        wait(page, 400)
        t = body(page)
        st = state(page)
        check('cancel keeps data', '重設學習資料？' not in t and len(st['studied']) >= 3 and len(st['history']) >= 4, f"studied={len(st['studied'])} history={len(st['history'])}")
        tid(page, 'reset-data').click()
        wait(page, 400)
        tid(page, 'reset-confirm').click()
        wait(page, 600)
        t = body(page)
        check('confirm reset -> /home', url(page) == '/home', url(page))
        check('reset toast', '已重設學習資料' in t, t[:300])
        st = state(page)
        check('state cleared after reset', st['studied'] == {} and st['history'] == [] and st['wrong'] == {} and st['bookmarks'] == {} and st['daily']['read'] == 0 and st['session'] is None, str(st)[:300])
        t = body(page)
        check('home shows zero progress', '已複習 0 / 222 章' in t and '連續學習 0 天' in t)
        shot(page, '14b-after-reset.png')

        section('Exams (歷屆試題)')
        tid(page, 'tab-exams').click()
        wait(page, 600)
        check('exams tab route', url(page) == '/exams', url(page))
        t = body(page)
        check('exams page head', '歷屆試題' in t and '年會考' in t and '題' in t, t[:200])
        check('exams summary shows 2923 questions', '2923' in t, t[:300])
        check('exams index mentions zoomable images', '附原卷圖表可點開放大' in t and '原卷題目、圖表與圖片選項可點一下放大' in t and '103 年為掃描原卷頁面' in t, t[:500])
        if tid(page, 'exam-year-114').count():
            tid(page, 'exam-year-114').click()
            wait(page, 350)
            check('exam year switch', '114 年會考' in body(page), body(page)[:300])
            tid(page, 'exam-year-115').click()
            wait(page, 350)
        tid(page, 'exam-subject-chinese').click()
        wait(page, 500)
        check('exam paper route', '/exams/paper/115/chinese' in url(page), url(page))
        t = body(page)
        check('exam paper lists questions', '115 年會考' in t and '國文' in t, t[:200])
        check('exam paper marks questions with images', '附圖' in t and '需看原卷' not in t, t[:400])
        check('exam paper q3 tagged 附圖', '附圖' in tid(page, 'exam-q-3').inner_text(), tid(page, 'exam-q-3').inner_text()[:120])
        check('exam paper q1 has no 附圖 tag', '附圖' not in tid(page, 'exam-q-1').inner_text(), tid(page, 'exam-q-1').inner_text()[:120])
        tid(page, 'exam-q-1').click()
        wait(page, 500)
        check('exam question route', '/exams/q/115-chinese-1' in url(page), url(page))
        t = body(page)
        check('exam question detail', '解析' in t and '對應章節' in t, t[:300])
        check('exam question without image shows no image card', '附原卷圖' not in t and page.locator('[data-testid^="exam-image-"]').count() == 0 and page.locator('[data-testid^="exam-passage-image-"]').count() == 0, t[:300])
        tid(page, 'exam-next').click()
        wait(page, 400)
        check('exam next question', '/exams/q/115-chinese-2' in url(page), url(page))
        tid(page, 'exam-prev').click()
        wait(page, 400)
        check('exam prev question', '/exams/q/115-chinese-1' in url(page), url(page))
        tid(page, 'exam-chapter-link').click()
        wait(page, 500)
        check('chapter route from exam', '/chapter/' in url(page), url(page))
        t = body(page)
        check('chapter shows exam record', '歷屆會考出現紀錄' in t, t[:400])
        check('chapter exam row for this question', tid(page, 'chapter-exam-115-chinese-1').count() == 1)
        check('chapter exam rows with images show thumbnails', tid(page, 'chapter-exam-thumb-109-chinese-44').count() == 1 and tid(page, 'chapter-exam-thumb-115-chinese-1').count() == 0)
        check('chapter exam rows hide explanation until opened', eqmap['109-chinese-44']['explain'] not in t and eqmap['115-chinese-1']['explain'] not in t and '解析：' not in tid(page, 'chapter-exam-109-chinese-44').inner_text(), t[:500])
        check('chapter exam thumbnail loaded', img_loaded(page, 'chapter-exam-thumb-109-chinese-44'))
        shot(page, 'exams-chapter-thumbs.png')
        # tab bar goes back to /exams root from a deep exam route
        tid(page, 'tab-exams').click()
        wait(page, 500)
        check('tab returns to exams root', url(page) == '/exams', url(page))

        # ---- 115-chinese-3: picture options, original-paper image + zoom modal ----
        tid(page, 'exam-subject-chinese').click()
        wait(page, 500)
        tid(page, 'exam-q-3').click()
        wait(page, 600)
        check('image question route', '/exams/q/115-chinese-3' in url(page), url(page))
        t = body(page)
        check('image question shows 附原卷圖 + hint + answer', '附原卷圖' in t and '本題選項為圖片，請對照上方原卷題目作答。' in t and '正確答案：D' in t, t[:400])
        check('stale note hidden once image exists', '原題選項為圖片，無法完整呈現。' not in t, t[:500])
        check('picture-option question skips text options', tid(page, 'exam-opt-0').count() == 0 and tid(page, 'exam-options-image-hint').count() == 1)
        check('question image card exists', tid(page, 'exam-image-115-chinese-3-full').count() == 1)
        check('question image decoded', img_loaded(page, 'exam-image-115-chinese-3-full'))
        shot(page, 'exams-q-image.png')
        tid(page, 'exam-image-115-chinese-3-full').click()
        wait(page, 500)
        check('image modal opens', tid(page, 'exam-image-modal').count() == 1 and '100%' in tid(page, 'exam-image-zoom-level').inner_text(), tid(page, 'exam-image-zoom-level').inner_text() if tid(page, 'exam-image-zoom-level').count() else 'no level')
        check('zoomed image decoded in modal', img_loaded(page, 'exam-image-zoomed'))
        w1 = tid(page, 'exam-image-zoomed').bounding_box()['width']
        tid(page, 'exam-zoom-in').click()
        wait(page, 300)
        check('zoom in -> 150%', '150%' in tid(page, 'exam-image-zoom-level').inner_text(), tid(page, 'exam-image-zoom-level').inner_text())
        tid(page, 'exam-zoom-in').click()
        wait(page, 300)
        w2 = tid(page, 'exam-image-zoomed').bounding_box()['width']
        check('zoom in -> 200% widens image', '200%' in tid(page, 'exam-image-zoom-level').inner_text() and w2 > w1 * 1.8, f"{w1} -> {w2}")
        shot(page, 'exams-q-image-zoom.png')
        tid(page, 'exam-zoom-out').click()
        wait(page, 300)
        check('zoom out -> 150%', '150%' in tid(page, 'exam-image-zoom-level').inner_text(), tid(page, 'exam-image-zoom-level').inner_text())
        tid(page, 'exam-image-close').click()
        wait(page, 800)
        check('image modal closes', tid(page, 'exam-image-modal').count() == 0)
        tid(page, 'exam-chapter-link').click()
        wait(page, 500)
        check('chapter thumbnail for image question', tid(page, 'chapter-exam-thumb-115-chinese-3').count() == 1 and img_loaded(page, 'chapter-exam-thumb-115-chinese-3'))

        # ---- 115-natural-45: passage image + picture options ----
        page.goto(BASE + 'exams/q/115-natural-45', wait_until='networkidle')
        wait(page, 1200)
        t = body(page)
        check('passage image question route', '/exams/q/115-natural-45' in url(page), url(page))
        check('passage image section + question image shown', '原卷選文' in t and tid(page, 'exam-passage-image-115-natural-g44-45-p13').count() == 1 and tid(page, 'exam-image-115-natural-45-full').count() == 1, t[:400])
        check('passage image decoded', img_loaded(page, 'exam-passage-image-115-natural-g44-45-p13'))
        check('question image (with passage) decoded', img_loaded(page, 'exam-image-115-natural-45-full'))
        check('passage image replaces raw groupText', '回答46～47題' not in t and '科學家設計實驗以研究水滴' not in t, t[:600])
        check('picture options hint + answer for 115-natural-45', tid(page, 'exam-options-image-hint').count() == 1 and '正確答案：D' in t)
        shot(page, 'exams-q-passage-image.png')
        tid(page, 'exam-passage-image-115-natural-g44-45-p13').click()
        wait(page, 500)
        check('passage image opens modal with caption', tid(page, 'exam-image-modal').count() == 1 and '原卷選文' in tid(page, 'exam-image-modal').inner_text(), tid(page, 'exam-image-modal').inner_text()[:120] if tid(page, 'exam-image-modal').count() else 'no modal')
        tid(page, 'exam-image-close').click()
        wait(page, 800)
        check('passage modal closes', tid(page, 'exam-image-modal').count() == 0)

        # ---- 103 scan page ----
        page.goto(BASE + 'exams/q/103-chinese-1', wait_until='networkidle')
        wait(page, 1200)
        t = body(page)
        check('103 question route', '/exams/q/103-chinese-1' in url(page), url(page))
        check('103 question shows scanned page image', '103 年原卷頁面（第 2 頁）' in t and tid(page, 'exam-image-103-chinese-p02').count() == 1 and tid(page, 'exam-opt-0').count() == 1, t[:400])
        check('103 scan image decoded', img_loaded(page, 'exam-image-103-chinese-p02'))
        shot(page, 'exams-q-103-page.png')

        # ---- English cloze blanks (vector underlines) restored as ______ ----
        page.goto(BASE + 'exams/q/115-english-2', wait_until='networkidle')
        wait(page, 800)
        t = body(page)
        check('english cloze blank shown as underscores', 'Rita ______ her dogs' in t and '\u2006' not in t, t[:400])
        shot(page, 'exams-q-english-blank.png')

        # ---- Math radicals (vector glyphs) restored as √ + superscripts compiled ----
        page.goto(BASE + 'exams/q/115-math-3', wait_until='networkidle')
        wait(page, 800)
        t = body(page)
        check('math stem shows radical signs', '若 √504 的最簡根式為 a √b' in t, t[:400])
        check('explanation exponents use ³ ² form', '504 = 2³ × 3² × 7' in t and '2^3' not in t, t[:600])
        shot(page, 'exams-q-math-radical.png')

        page.goto(BASE + 'exams/q/115-math-7', wait_until='networkidle')
        wait(page, 800)
        t = body(page)
        check('math superscripts compiled without literal tags', '4x² − 3x − 5' in t and '<sup>' not in t and '</sup>' not in t, t[:400])
        check('explanation exponents use ² form', '4x² − 3x − 5' in t.split('解析', 1)[-1] and '4x^2' not in t, t[:600])

        page.goto(BASE + 'exams/q/104-math-6', wait_until='networkidle')
        wait(page, 800)
        t = body(page)
        check('math options show compiled superscripts', '−6x² + 4x' in t and '(3x − 2)²' in t and '<sup>' not in t, t[:500])

        page.goto(BASE + 'exams/q/115-natural-19', wait_until='networkidle')
        wait(page, 800)
        t = body(page)
        check('natural subscripts compiled (CH₄ / CO₂)', 'CH₄' in t and 'CO₂' in t and '<sub>' not in t, t[:500])

        section('Past-exam quiz + chapter exam inclusion')
        page.goto(BASE + 'quiz', wait_until='networkidle')
        wait(page, 800)
        t = body(page)
        check('quiz setup links to standalone past-exam quiz', tid(page, 'go-exam-quiz').count() == 1 and '會考歷屆試題' in t, t[:400])
        tid(page, 'go-exam-quiz').click()
        wait(page, 600)
        check('exam quiz setup route', url(page) == '/exams/quiz', url(page))
        t = body(page)
        check('exam quiz setup explains modes + filters', '刷歷屆試題' in t and '作答模式' in t and '年度' in t and '科目' in t and '題數' in t, t[:500])
        check('exam quiz setup defaults to all years/subjects', tid(page, 'exam-quiz-year-all').count() == 1 and tid(page, 'exam-quiz-subject-all').count() == 1 and tid(page, 'exam-quiz-count-20').count() == 1 and tid(page, 'start-exam-quiz').count() == 1)

        # Filter to 115 年・自然・10 題 and start
        tid(page, 'exam-quiz-year-115').click()
        wait(page, 250)
        tid(page, 'exam-quiz-subject-natural').click()
        wait(page, 250)
        tid(page, 'exam-quiz-count-10').click()
        wait(page, 250)
        t = body(page)
        check('exam quiz filter summary updates', '115 年會考・自然' in t and '50' in t and '10' in t, t[:500])
        shot(page, 'exams-quiz-setup.png')
        tid(page, 'start-exam-quiz').click()
        wait(page, 700)
        check('standalone exam quiz starts with from=exam', url(page) == '/quiz/run?from=exam' and '會考題・練習模式' in body(page), url(page) + ' ' + body(page)[:200])
        st = state(page)
        sess = st['session']
        check('standalone exam session shape', sess is not None and len(sess['items']) == 10 and sess['mode'] == 'practice' and sess['scopeLabel'] == '115 年會考・自然' and sess['retrySpec'] == {'kind': 'exam', 'years': [115], 'subjects': ['natural'], 'count': 10}, str(sess and {k: sess[k] for k in ('mode', 'scopeLabel', 'retrySpec')}))
        check('standalone exam items are past-exam questions with original A–D order', sess is not None and all(it['quizId'] in eqmap and it['order'] == [0, 1, 2, 3] for it in sess['items']), str(sess and sess['items'][:2]))
        t = body(page)
        check('exam run shows counter + exam meta', '1 / 10' in t and '115 年會考' in t and '自然・第' in t, t[:500])

        # Answer Q1 wrong, then the remaining 9 correctly
        chapter_mixed_pic_seen = False  # placeholder so later variable name is clearly separate
        first_item = sess['items'][0]
        first_id = first_item['quizId']
        first_eq = eqmap[first_id]
        first_answer_disp = first_item['order'].index(first_eq['answer'])
        tid(page, f'opt-{(first_answer_disp + 1) % 4}').click()
        wait(page, 400)
        t = body(page)
        check('practice wrong exam answer shows verdict + explanation', '答錯了，正確答案是' in t and '解析：' in t, t[:400])
        if first_eq['optionsFromImage']:
            check('picture-option exam question shows letter tiles + hint', '本題選項為圖片' in t and tid(page, 'opt-0').count() == 1 and tid(page, 'opt-3').count() == 1, t[:500])
        else:
            check('text exam question shows its option text', any(o and o[:10] in t for o in first_eq['options']), t[:500])
        check('wrong exam answer recorded in wrongbook', first_id in state(page)['wrong'])
        shot(page, 'exams-quiz-practice.png')
        tid(page, 'next-question').click()
        wait(page, 400)
        for _ in range(9):
            st_i = state(page)
            s_i = st_i['session']
            item_i = s_i['items'][s_i['index']]
            eq_i = eqmap[item_i['quizId']]
            tid(page, f"opt-{item_i['order'].index(eq_i['answer'])}").click()
            wait(page, 250)
            tid(page, 'next-question').click()
            wait(page, 400)
        check('standalone exam result route reached', url(page).startswith('/result/'), url(page))
        t = body(page)
        check('standalone exam result 9 / 10 with exam scope', '9 / 10' in t and '115 年會考・自然・練習模式' in t and '錯題檢視' in t, t[:600])
        check('wrong review card for exam question exists', tid(page, f'result-wrong-{first_id}').count() == 1 and '年會考' in t and '你的答案：' in t and '正確答案：' in t, t[:700])
        if first_eq['images']:
            key0 = first_eq['images'][0]
            check('wrong exam review shows original image', tid(page, f'result-wrong-image-{key0}').count() == 1 and img_loaded(page, f'result-wrong-image-{key0}'), t[:400])
        if first_eq['optionsFromImage']:
            check('wrong picture-option review shows answer letter', ('正確答案：' + 'ABCD'[first_eq['answer']]) in t, t[:600])
        shot(page, 'exams-quiz-result.png')
        rec = state(page)['history'][0]
        check('exam history record keeps retrySpec + wrong id', len(state(page)['history']) == 1 and rec['retrySpec'] == {'kind': 'exam', 'years': [115], 'subjects': ['natural'], 'count': 10} and len(rec['wrong']) == 1 and rec['wrong'][0]['q'] == first_id and rec['total'] == 10 and rec['correct'] == 9, str(rec)[:300])

        # Retry from result rebuilds a fresh standalone exam drill
        tid(page, 'retry-record').click()
        wait(page, 700)
        check('exam retry starts new run from exam', url(page) == '/quiz/run?from=exam' and '會考題・練習模式' in body(page), url(page) + ' ' + body(page)[:200])
        st2 = state(page)
        s2 = st2['session']
        check('exam retry session has same scope/mode/spec', s2 is not None and len(s2['items']) == 10 and s2['scopeLabel'] == '115 年會考・自然' and s2['retrySpec'] == rec['retrySpec'] and all(it['quizId'] in eqmap and it['order'] == [0, 1, 2, 3] for it in s2['items']), str(s2 and {k: s2[k] for k in ('scopeLabel', 'retrySpec')}))

        # Selecting 全部 for the question count keeps the original paper order (no shuffle).
        page.goto(BASE + 'exams/quiz', wait_until='networkidle')
        wait(page, 700)
        t = body(page)
        check('exam quiz setup labels all as original paper order', '全部（原卷順序）' in t and '選「全部」依原卷順序出題' in t, t[:500])
        tid(page, 'exam-quiz-year-115').click()
        wait(page, 250)
        tid(page, 'exam-quiz-subject-natural').click()
        wait(page, 250)
        tid(page, 'exam-quiz-count-all').click()
        wait(page, 250)
        t = body(page)
        check('exam quiz all-count filter summary updates', '115 年會考・自然' in t and '50' in t, t[:500])
        shot(page, 'exams-quiz-setup-all.png')
        tid(page, 'start-exam-quiz').click()
        wait(page, 700)
        s_all = state(page)['session']
        expected_all_ids = [q['id'] for q in sorted((q for q in eqmap.values() if q['year'] == 115 and q['subject'] == 'natural'), key=lambda q: q['no'])]
        check('exam quiz all-count starts run with 50 questions', url(page) == '/quiz/run?from=exam' and s_all is not None and s_all['count'] == 50 and s_all['scopeLabel'] == '115 年會考・自然' and s_all['retrySpec'] == {'kind': 'exam', 'years': [115], 'subjects': ['natural'], 'count': 0}, str(s_all and {k: s_all[k] for k in ('count', 'scopeLabel', 'retrySpec')})[:300])
        check('exam quiz all-count keeps original paper order', s_all is not None and [it['quizId'] for it in s_all['items']] == expected_all_ids and all(it['order'] == [0, 1, 2, 3] for it in s_all['items']), str(s_all and [it['quizId'] for it in s_all['items'][:6]]))
        check('exam quiz all-count run starts at original Q1', '1 / 50' in body(page) and '115 年會考' in body(page) and '自然・第 1 題' in body(page), body(page)[:500])

        # Wrongbook shows the exam question with exam tags and original-paper link
        page.goto(BASE + 'wrongbook', wait_until='networkidle')
        wait(page, 800)
        t = body(page)
        exam_wrong_card = tid(page, f'wrong-card-{first_id}').inner_text() if tid(page, f'wrong-card-{first_id}').count() else ''
        check('wrongbook lists exam question with exam tags', tid(page, f'wrong-card-{first_id}').count() == 1 and '年會考' in exam_wrong_card and '看原卷題目' in exam_wrong_card and '點一下查看選項、答案與解析' in exam_wrong_card and '解析：' not in exam_wrong_card and '正確答案' not in exam_wrong_card, exam_wrong_card[:500])
        check('wrongbook exam card links to original question', tid(page, f'wrong-exam-link-{first_id}').count() == 1)
        tid(page, f'wrong-reveal-{first_id}').click()
        wait(page, 300)
        exam_wrong_card = tid(page, f'wrong-card-{first_id}').inner_text()
        check('wrongbook exam card reveals explanation after tap', '解析：' in exam_wrong_card and '收合答案與解析' in exam_wrong_card, exam_wrong_card[:600])
        if first_eq['optionsFromImage']:
            check('wrongbook picture-option exam card shows hint after reveal', '本題選項為圖片' in exam_wrong_card and f"正確答案：{'ABCD'[first_eq['answer']]}" in exam_wrong_card, exam_wrong_card[:700])
        shot(page, 'wrongbook-exam.png')

        # Chapter page: add all past-exam questions of english-9-1-1 to the chapter quiz
        page.goto(BASE + 'chapter/english-9-1-1', wait_until='networkidle')
        page.wait_for_timeout(1200)
        t = body(page)
        check('chapter page offers adding past-exam questions', tid(page, 'chapter-exam-none').count() == 1 and tid(page, 'chapter-exam-2').count() == 1 and '加入這次章節測驗' in t and '全部（2 題）' in t, t[:700])
        tid(page, 'chapter-exam-2').click()
        wait(page, 300)
        t = body(page)
        check('chapter picker updates quiz button + summary', '本章＋歷屆（6 題）' in t and '本次測驗：章節題庫 4 題＋歷屆試題 2 題，共 6 題' in t, t[:700])
        shot(page, 'chapter-exam-picker.png')
        tid(page, 'start-chapter-quiz').click()
        wait(page, 700)
        st = state(page)
        s = st['session']
        exam_ids = {qid for qid, eq in eqmap.items() if eq['chapterId'] == 'english-9-1-1'}
        check('chapter+exam quiz starts with 6 mixed items', url(page) == '/quiz/run' and s is not None and len(s['items']) == 6 and s['scopeLabel'].endswith('（含歷屆）') and s['retrySpec'] == {'kind': 'chapter', 'chapterId': 'english-9-1-1', 'examCount': 2}, str(s and {k: s[k] for k in ('scopeLabel', 'retrySpec')}))
        check('chapter+exam quiz includes 4 curated + 2 exam ids', s is not None and len([it for it in s['items'] if it['quizId'] in exam_ids]) == 2 and len([it for it in s['items'] if it['quizId'] in qmap]) == 4, str(s and [it['quizId'] for it in s['items']]))
        check('chapter exam items keep original option order', all(it['order'] == [0, 1, 2, 3] for it in s['items'] if it['quizId'] in exam_ids))

        for _ in range(6):
            st_i = state(page)
            s_i = st_i['session']
            item_i = s_i['items'][s_i['index']]
            qid_i = item_i['quizId']
            if qid_i in exam_ids:
                eq_i = eqmap[qid_i]
                if qid_i == '104-english-12':
                    wait(page, 500)
                    t = body(page)
                    check('mixed quiz shows picture-option exam question with image + tiles', '本題選項為圖片' in t and tid(page, 'opt-0').count() == 1 and tid(page, 'opt-3').count() == 1 and tid(page, 'exam-image-104-english-12-full').count() == 1, t[:500])
                    check('mixed quiz exam image decoded', img_loaded(page, 'exam-image-104-english-12-full'))
                    chapter_mixed_pic_seen = True
                    shot(page, 'quiz-exam-picture-options.png')
                answer_disp = item_i['order'].index(eq_i['answer'])
            else:
                answer_disp = item_i['order'].index(qmap[qid_i]['answer'])
            tid(page, f'opt-{answer_disp}').click()
            wait(page, 250)
            tid(page, 'next-question').click()
            wait(page, 400)
        check('mixed chapter+exam quiz included the picture-option question', chapter_mixed_pic_seen)
        check('chapter+exam result reached 6 / 6 with included-exam scope', url(page).startswith('/result/') and '6 / 6' in body(page) and '（含歷屆）' in body(page), body(page)[:700])
        rec2 = state(page)['history'][0]
        check('chapter+exam history retains chapter retrySpec', rec2['retrySpec'] == {'kind': 'chapter', 'chapterId': 'english-9-1-1', 'examCount': 2} and rec2['total'] == 6 and rec2['correct'] == 6 and rec2['scopeLabel'].endswith('（含歷屆）'), str(rec2)[:300])

        section('Dark mode + sound effects')
        page.goto(BASE + 'me', wait_until='networkidle')
        wait(page, 900)
        check('me page shows appearance + sound switches', tid(page, 'toggle-dark-mode').count() == 1 and tid(page, 'toggle-answer-sound').count() == 1 and '外觀與音效' in body(page) and '不中斷背景音樂' in body(page))
        check('ui prefs start unset (light + sound on)', page.evaluate("() => localStorage.getItem('capreview.ui.v1')") is None)
        tid(page, 'toggle-dark-mode').click()
        wait(page, 600)
        pref = json.loads(page.evaluate("() => localStorage.getItem('capreview.ui.v1')"))
        check('dark mode preference saved', pref == {'theme': 'dark', 'sound': True}, str(pref))
        has_dark_bg = page.evaluate("""() => Array.from(document.querySelectorAll('div')).some(e => getComputedStyle(e).backgroundColor === 'rgb(14, 25, 24)')""")
        has_light_bg = page.evaluate("""() => Array.from(document.querySelectorAll('div')).some(e => getComputedStyle(e).backgroundColor === 'rgb(247, 244, 238)')""")
        check('dark palette applied immediately (page frame + cards)', has_dark_bg and not has_light_bg, f"dark={has_dark_bg} light={has_light_bg}")
        shot(page, 'dark-me.png')

        tid(page, 'tab-home').click()
        wait(page, 700)
        check('home stays dark after tab switch', page.evaluate("""() => Array.from(document.querySelectorAll('div')).some(e => getComputedStyle(e).backgroundColor === 'rgb(14, 25, 24)')"""))
        shot(page, 'dark-home.png')

        page.reload(wait_until='networkidle')
        page.wait_for_timeout(1000)
        pref_after_reload = json.loads(page.evaluate("() => localStorage.getItem('capreview.ui.v1')"))
        check('dark mode persists across reload', pref_after_reload['theme'] == 'dark' and page.evaluate("""() => Array.from(document.querySelectorAll('div')).some(e => getComputedStyle(e).backgroundColor === 'rgb(14, 25, 24)')"""), str(pref_after_reload))

        page.goto(BASE + 'exams/quiz', wait_until='networkidle')
        page.wait_for_timeout(900)
        shot(page, 'dark-exam-setup.png')
        page.goto(BASE + 'chapter/chinese-7-1-1', wait_until='networkidle')
        page.wait_for_timeout(1100)
        has_dark_chapter = page.evaluate("""() => Array.from(document.querySelectorAll('div')).some(e => getComputedStyle(e).backgroundColor === 'rgb(14, 25, 24)')""")
        check('chapter page uses dark palette', has_dark_chapter)
        shot(page, 'dark-chapter.png')

        # Record HTMLAudioElement.play calls before answering so we can verify answer SFX.
        page.evaluate("""() => {
            window.__plays = [];
            const orig = HTMLMediaElement.prototype.play;
            HTMLMediaElement.prototype.play = function() { window.__plays.push(this.src); return orig.apply(this, arguments); };
        }""")
        tid(page, 'start-chapter-quiz').click()
        wait(page, 700)
        check('quiz run starts in dark mode', url(page) == '/quiz/run' and page.evaluate("""() => Array.from(document.querySelectorAll('div')).some(e => getComputedStyle(e).backgroundColor === 'rgb(14, 25, 24)')"""), url(page))
        shot(page, 'dark-quiz.png')
        st_q = state(page)
        item_q = st_q['session']['items'][st_q['session']['index']]
        correct_disp = item_q['order'].index(qmap[item_q['quizId']]['answer'])
        tid(page, f'opt-{correct_disp}').click()
        wait(page, 240)
        shot(page, 'dark-quiz-celebrate.png')
        wait(page, 500)
        plays = page.evaluate("() => window.__plays || []")
        check('correct answer plays the ding sound immediately (sound on)', any('correct' in src for src in plays), str(plays))
        check('dark quiz feedback visible (答對了 + 解析)', '答對了！' in body(page) and '解析：' in body(page), body(page)[:300])
        check('correct answer shows celebration effect (pop + confetti burst)', tid(page, 'correct-effect').count() == 1 and tid(page, 'correct-burst').count() == 1 and page.locator('[data-testid="correct-particle"]').count() == 12, body(page)[:160])
        check('correct feedback shows +1 badge', '+1' in body(page))
        shot(page, 'dark-quiz-answered.png')

        # Second question (wrong): wrong sound also fires right away and no celebration burst appears.
        tid(page, 'next-question').click()
        wait(page, 500)
        st_qn = state(page)
        item_qn = st_qn['session']['items'][st_qn['session']['index']]
        ans_qn = qmap[item_qn['quizId']]['answer']
        tid(page, f"opt-{item_qn['order'].index((ans_qn + 1) % 4)}").click()
        wait(page, 700)
        plays_n = page.evaluate("() => window.__plays || []")
        check('second question wrong answer plays the lower tone (early questions work)', any('wrong' in src for src in plays_n) and len(plays_n) >= 2, str(plays_n))
        check('wrong answer has no celebration effect', tid(page, 'correct-burst').count() == 0 and tid(page, 'correct-effect').count() == 0)

        # Toggle sound off in 我的: pref saved, then a wrong answer plays no additional sound.
        page.goto(BASE + 'me', wait_until='networkidle')
        wait(page, 900)
        tid(page, 'toggle-answer-sound').click()
        wait(page, 500)
        pref_sound = json.loads(page.evaluate("() => localStorage.getItem('capreview.ui.v1')"))
        check('answer sound toggle saved', pref_sound == {'theme': 'dark', 'sound': False}, str(pref_sound))
        page.goto(BASE + 'quiz/run', wait_until='networkidle')
        page.wait_for_timeout(900)
        page.evaluate("""() => {
            window.__plays = [];
            const orig = HTMLMediaElement.prototype.play;
            HTMLMediaElement.prototype.play = function() { window.__plays.push(this.src); return orig.apply(this, arguments); };
        }""")
        if tid(page, 'next-question').count():
            tid(page, 'next-question').click()
            wait(page, 500)
        st_q2 = state(page)
        if st_q2['session'] and not st_q2['session']['finished']:
            item_q2 = st_q2['session']['items'][st_q2['session']['index']]
            ans2 = qmap[item_q2['quizId']]['answer']
            wrong_disp2 = item_q2['order'].index((ans2 + 1) % 4)
            tid(page, f'opt-{wrong_disp2}').click()
            wait(page, 700)
            plays2 = page.evaluate("() => window.__plays || []")
            check('sound off: wrong answer does not play audio', plays2 == [], str(plays2))
        else:
            check('sound off: wrong answer does not play audio', False, 'quiz session not resumable')

        page.goto(BASE + 'me', wait_until='networkidle')
        wait(page, 900)
        tid(page, 'toggle-answer-sound').click()
        wait(page, 300)
        tid(page, 'toggle-dark-mode').click()
        wait(page, 500)
        pref_light = json.loads(page.evaluate("() => localStorage.getItem('capreview.ui.v1')"))
        has_light_back = page.evaluate("""() => Array.from(document.querySelectorAll('div')).some(e => getComputedStyle(e).backgroundColor === 'rgb(247, 244, 238)')""")
        check('dark mode can switch back to light immediately', pref_light == {'theme': 'light', 'sound': True} and has_light_back, str(pref_light))

        section('Chapter details and comparison tables')
        page.goto(BASE + 'chapter/history-8-1-6', wait_until='networkidle')
        page.wait_for_timeout(1200)
        check('history chapter route', url(page) == '/chapter/history-8-1-6', url(page))
        t = body(page)
        check('chapter shows extended explanations section', '深入解析' in t and '5 則' in t and page.locator('[data-testid^="chapter-detail-"]').count() == 5, t[:300])
        check('extended explanations cover reforms', '自強運動：器物層面的西化' in t and '戊戌變法：制度層面的短暫嘗試' in t and '庚子後新政與預備立憲' in t, t[:600])
        check('chapter shows comparison tables section', '觀念對照表' in t and '2 表' in t and page.locator('[data-testid^="chapter-table-"]').count() >= 2, t[:300])
        check('reform comparison table content', '清末三大改革對照表' in t and '自強運動（洋務）1861–1894' in t and '戊戌變法（維新）1898' in t and '庚子後新政 1901–1911' in t, t[:600])
        check('treaty comparison table content', '清末重要條約對照表' in t and '南京條約' in t and '馬關條約' in t and '辛丑條約' in t, t[:600])
        shot(page, 'chapter-history-details.png')
        shot(page, 'chapter-history-tables.png')

        section('Chapter details across subjects')
        representative_chapters = [
            ('chinese-7-1-1', '國語文'),
            ('english-7-1-1', '英語文'),
            ('math-7-1-1', '數學'),
            ('history-7-1-1', '歷史'),
            ('geography-7-1-1', '地理'),
            ('civics-7-1-1', '公民與社會'),
            ('biology-7-1-1', '生物'),
            ('physicochem-8-1-1', '理化'),
            ('geoscience-9-1-1', '地球科學'),
        ]
        for chapter_id, subject_name in representative_chapters:
            page.goto(BASE + f'chapter/{chapter_id}', wait_until='networkidle')
            page.wait_for_timeout(900)
            t = body(page)
            check(f'{subject_name} chapter shows deep-dive details', '深入解析' in t and '觀念對照表' in t and page.locator('[data-testid^="chapter-detail-"]').count() >= 4, t[:240])
            check(f'{subject_name} chapter has at least one table', page.locator('[data-testid^="chapter-table-"]').count() >= 1, t[:240])
        shot(page, 'chapter-details-across-subjects.png')

        section('Geography terrain and climate figures')
        page.goto(BASE + 'chapter/geography-7-1-1', wait_until='networkidle')
        wait(page, 1000)
        t = body(page)
        check('geography map chapter shows contour interpretation figure', '圖解' in t and '1 圖' in t and tid(page, 'chapter-figure-contour-landforms').count() == 1 and page.locator('[data-testid="chapter-figure-contour-landforms"] svg').count() >= 1 and '等高線密集代表坡度陡' in t, t[:700])
        shot(page, 'chapter-geography-contour.png')

        page.goto(BASE + 'chapter/geography-7-1-3', wait_until='networkidle')
        wait(page, 1000)
        t = body(page)
        check('geography terrain chapter shows Taiwan terrain profile with legend', tid(page, 'chapter-figure-tw-terrain-profile').count() == 1 and '臺灣地形東西向剖面示意圖' in t and '中央山脈（玉山 3952m）' in t and '花東縱谷（板塊交界谷地）' in t and page.locator('[data-testid="chapter-figure-tw-terrain-profile"] svg').count() >= 1, t[:800])
        check('Taiwan terrain map renders detailed coastline, regions and callouts', page.locator('[data-testid="chapter-figure-tw-terrain-profile"] [data-testid="figure-terrain-map"] path').count() >= 45 and '中央山脈' in t and '花東縱谷' in t and '澎湖' in t, t[:800])

        page.goto(BASE + 'chapter/geography-7-1-5', wait_until='networkidle')
        wait(page, 1100)
        t = body(page)
        weather_ids = ['global-wind-belts', 'tw-monsoon', 'climate-classify', 'climate-graphs-tropical', 'climate-graphs-temperate']
        check('weather chapter shows five climate and wind figures', '5 圖' in t and all(tid(page, f'chapter-figure-{fid}').count() == 1 for fid in weather_ids), t[:800])
        check('global wind belts and Taiwan monsoon figures render SVG', page.locator('[data-testid="chapter-figure-global-wind-belts"] svg').count() >= 1 and page.locator('[data-testid="chapter-figure-tw-monsoon"] svg').count() >= 1 and '東北信風' in t and '西南季風' in t, t[:800])
        check('climate classification key lists all climate types and criteria', page.locator('[data-testid^="climate-key-"]').count() == 10 and '最冷月 > 18°C' in t and '最暖月 < 10°C' in t and '冬雨夏乾' in t and '高地氣候' in t, t[:900])
        chart_names = ['熱帶雨林', '熱帶季風', '溫帶季風', '地中海', '溫帶海洋性', '溫帶大陸性']
        check('climographs show all six tropical/temperate climate charts', all(tid(page, f'climate-chart-{name}').count() == 1 for name in chart_names) and '月降水量' in t and '0–600 mm' in t and '月均溫折線' in t, t[:900])
        shot(page, 'chapter-geography-climate.png')

        page.goto(BASE + 'chapter/geography-8-1-2', wait_until='networkidle')
        wait(page, 1000)
        t = body(page)
        check('China climate chapter shows climate map and arid/highland climographs', tid(page, 'chapter-figure-cn-climate-map').count() == 1 and tid(page, 'chapter-figure-climate-graphs-arid-highland').count() == 1 and '溫帶季風' in t and '副熱帶季風' in t and '高地氣候' in t and '熱帶沙漠' in t and '寒帶苔原' in t, t[:900])
        check('climate maps render SVG regions and legend', page.locator('[data-testid="chapter-figure-cn-climate-map"] svg').count() >= 1 and page.locator('[data-testid="figure-climate-map"]').count() >= 1 and tid(page, 'climate-chart-熱帶沙漠').count() == 1, t[:700])
        check('China climate map renders detailed clipped zones, coastline and boundary label', page.locator('[data-testid="chapter-figure-cn-climate-map"] [data-testid="figure-climate-map"] path').count() >= 35 and '溫帶大陸性' in t and '秦嶺—淮河' in t and '臺灣' in t, t[:900])

        page.goto(BASE + 'chapter/geography-8-2-2', wait_until='networkidle')
        wait(page, 1000)
        t = body(page)
        check('South Asia chapter shows terrain, monsoon and climate map figures', '3 圖' in t and all(tid(page, f'chapter-figure-{fid}').count() == 1 for fid in ['south-asia-terrain', 'south-asia-monsoon', 'south-asia-climate-map']) and '南亞三大地形區剖面示意圖' in t and '德干高原' in t and '西南季風' in t, t[:900])

        page.goto(BASE + 'search', wait_until='networkidle')
        wait(page, 800)
        tid(page, 'search-input').fill('三級階梯地形剖面')
        wait(page, 500)
        check('search finds geography climate/terrain figures', tid(page, 'search-result-geography-8-1-1').count() == 1 and '中國三級階梯地形剖面示意圖' in tid(page, 'search-result-geography-8-1-1').inner_text(), body(page)[:600])
        tid(page, 'search-input').fill('最暖月 < 10°C')
        wait(page, 500)
        check('search finds figure climate identification criteria', tid(page, 'search-result-geography-7-1-5').count() == 1 and '最暖月' in tid(page, 'search-result-geography-7-1-5').inner_text(), body(page)[:600])

        section('Custom study plan + home-screen widget preview')
        page.goto(BASE + 'home', wait_until='networkidle')
        page.wait_for_timeout(1000)
        check('home shows empty today-plan card before planning', tid(page, 'today-plan-card').count() == 1 and '今日讀書計畫' in body(page) and tid(page, 'today-plan-empty-cta').count() == 1)
        tid(page, 'today-plan-empty-cta').click()
        wait(page, 600)
        check('empty plan CTA opens planner', url(page) == '/plan', url(page))
        t = body(page)
        check('planner shows countdown and instructions', '讀書計畫' in t and '國中教育會考' in t and f'距會考' in t and '桌面小工具' in t and '把小工具放到 Android 桌面' in t, t[:500])
        check('planner preview shows exam countdown and empty state', tid(page, 'plan-widget-preview').count() == 1 and f'距會考 {EXAM_DAYS} 天' in tid(page, 'plan-widget-preview').inner_text() and '尚未安排' in tid(page, 'plan-widget-preview').inner_text(), tid(page, 'plan-widget-preview').inner_text()[:300])
        check('planner widget steps visible', '長按' in tid(page, 'plan-widget-steps').inner_text() and '今日讀書計畫' in body(page))
        shot(page, 'plan-empty.png')

        # Add math: 3 chapters + 25 questions
        tid(page, 'plan-add-task').click()
        wait(page, 400)
        check('add-task sheet opens with defaults', '新增科目計畫' in body(page) and tid(page, 'plan-chapters-value').inner_text() == '1' and tid(page, 'plan-questions-value').inner_text() == '10')
        tid(page, 'plan-subject-math').click()
        tid(page, 'plan-chapters-plus').click()
        tid(page, 'plan-chapters-plus').click()
        tid(page, 'plan-question-preset-20').click()
        tid(page, 'plan-questions-plus').click()
        wait(page, 200)
        check('steppers/presets update draft', tid(page, 'plan-chapters-value').inner_text() == '3' and tid(page, 'plan-questions-value').inner_text() == '25')
        shot(page, 'plan-editor.png')
        tid(page, 'plan-save-task').click()
        wait(page, 500)
        st_plan = state(page)
        check('saved plan persists today math task (3 chapters / 25 questions)', st_plan['plan']['days'].get(TODAY_ISO) == [{'subjectId': 'math', 'chapters': 3, 'questions': 25}] and st_plan['plan']['updatedAt'] > 0, str(st_plan.get('plan')))
        t = body(page)
        check('day card shows saved subject and targets', '數學' in t and '讀 3 章・寫 25 題' in t, t[:500])
        check('upcoming list shows today', tid(page, f'plan-upcoming-{TODAY_ISO}').count() == 1 and '數學 讀 3 章・寫 25 題' in tid(page, f'plan-upcoming-{TODAY_ISO}').inner_text())

        # Add english with 0 chapters + 10 questions
        tid(page, 'plan-add-task').click()
        wait(page, 400)
        tid(page, 'plan-subject-english').click()
        tid(page, 'plan-chapters-minus').click()
        wait(page, 200)
        check('chapter stepper allows 0 (questions-only plan)', tid(page, 'plan-chapters-value').inner_text() == '0' and tid(page, 'plan-questions-value').inner_text() == '10')
        tid(page, 'plan-save-task').click()
        wait(page, 500)
        st_plan2 = state(page)
        today_tasks = st_plan2['plan']['days'].get(TODAY_ISO)
        check('saved today tasks ordered by subject (english then math)', today_tasks == [{'subjectId': 'english', 'chapters': 0, 'questions': 10}, {'subjectId': 'math', 'chapters': 3, 'questions': 25}], str(today_tasks))
        check('day card and upcoming show both subjects', '英語文' in body(page) and '寫 10 題' in body(page) and '2 科・讀 3 章・寫 35 題' in body(page))
        check('widget preview reflects today plan', f'距會考 {EXAM_DAYS} 天' in tid(page, 'plan-widget-preview').inner_text() and '2 科・讀 3 章・寫 35 題' in tid(page, 'plan-widget-preview').inner_text() and '數學' in tid(page, 'plan-widget-preview').inner_text(), tid(page, 'plan-widget-preview').inner_text()[:400])

        # Edit math task to 4 chapters
        tid(page, 'plan-task-math').click()
        wait(page, 400)
        check('edit sheet opens with existing values', '編輯科目計畫' in body(page) and tid(page, 'plan-chapters-value').inner_text() == '3' and tid(page, 'plan-questions-value').inner_text() == '25')
        tid(page, 'plan-chapters-plus').click()
        tid(page, 'plan-save-task').click()
        wait(page, 500)
        math_after_edit = [x for x in state(page)['plan']['days'].get(TODAY_ISO, []) if x['subjectId'] == 'math']
        check('edited math task saved', math_after_edit == [{'subjectId': 'math', 'chapters': 4, 'questions': 25}], str(math_after_edit))

        # Delete english: cancel then confirm
        tid(page, 'plan-delete-english').click()
        wait(page, 300)
        check('delete confirmation sheet opens', '刪除這筆計畫？' in body(page) and '英語文' in body(page))
        tid(page, 'plan-confirm-cancel').click()
        wait(page, 300)
        check('delete cancel keeps english task', [x['subjectId'] for x in state(page)['plan']['days'].get(TODAY_ISO, [])] == ['english', 'math'])
        tid(page, 'plan-delete-english').click()
        wait(page, 300)
        tid(page, 'plan-confirm-delete').click()
        wait(page, 500)
        check('delete confirm removes english and saves toast', [x['subjectId'] for x in state(page)['plan']['days'].get(TODAY_ISO, [])] == ['math'] and '已刪除計畫' in body(page))

        # Plan tomorrow via calendar
        TOMORROW = TODAY + timedelta(days=1)
        TOMORROW_ISO = TOMORROW.isoformat()
        if tid(page, f'plan-day-{TOMORROW_ISO}').count() == 0:
            tid(page, 'plan-month-next').click()
            wait(page, 350)
        tid(page, f'plan-day-{TOMORROW_ISO}').click()
        wait(page, 350)
        check('calendar selects tomorrow with empty state', tid(page, 'plan-day-card').count() == 1 and '這天還沒有安排' in body(page))
        tid(page, 'plan-add-task').click()
        wait(page, 400)
        tid(page, 'plan-subject-chinese').click()
        tid(page, 'plan-save-task').click()
        wait(page, 500)
        st_plan3 = state(page)
        check('tomorrow task saved (chinese 1 chapter / 10 questions)', st_plan3['plan']['days'].get(TOMORROW_ISO) == [{'subjectId': 'chinese', 'chapters': 1, 'questions': 10}], str(st_plan3['plan']['days'].get(TOMORROW_ISO)))
        check('upcoming list now has two planned days', tid(page, f'plan-upcoming-{TODAY_ISO}').count() == 1 and tid(page, f'plan-upcoming-{TOMORROW_ISO}').count() == 1 and '國文 讀 1 章・寫 10 題' in tid(page, f'plan-upcoming-{TOMORROW_ISO}').inner_text())
        shot(page, 'plan-filled.png')

        # Home reflects today's plan + live progress
        page.goto(BASE + 'home', wait_until='networkidle')
        page.wait_for_timeout(900)
        st_home = state(page)
        exp_read = min(st_home['daily']['read'], 4)
        exp_ans = min(st_home['daily']['answered'], 25)
        exp_progress = f'已讀 {exp_read} / 4 章・已寫 {exp_ans} / 25 題'
        t = body(page)
        check('home today-plan card shows saved plan targets', '今日讀書計畫' in t and '1 科・讀 4 章・寫 25 題' in t and '數學' in t and '讀 4 章・寫 25 題' in t, t[:600])
        check('home today-plan progress uses real daily activity', tid(page, 'today-plan-progress').inner_text() == exp_progress, f"{tid(page, 'today-plan-progress').inner_text()} != {exp_progress}")
        shot(page, 'plan-home-card.png')

        # Start a practice quiz straight from today's plan
        tid(page, 'today-plan-start-math').click()
        wait(page, 800)
        st_started = state(page)
        sess = st_started['session']
        check('plan start button launches subject practice quiz', url(page).startswith('/quiz/run') and sess['mode'] == 'practice' and sess['scopeLabel'] == '數學・今日計畫 25 題' and len(sess['items']) == 25 and all(x['quizId'].startswith('math-') for x in sess['items']), str(sess)[:300])
        check('quiz run opens from plan with options rendered', tid(page, 'opt-0').count() >= 1, body(page)[:300])

        # Planner clear-all clears plan only, not study progress
        page.goto(BASE + 'plan', wait_until='networkidle')
        page.wait_for_timeout(900)
        tid(page, 'plan-clear-all').click()
        wait(page, 300)
        check('clear-all confirmation copy mentions only plan removed', '清除全部讀書計畫？' in body(page) and '不會清除已複習章節' in body(page))
        tid(page, 'plan-confirm-delete').click()
        wait(page, 500)
        st_cleared = state(page)
        check('clear-all empties plan but keeps studied chapters', st_cleared['plan']['days'] == {} and len(st_cleared['studied']) > 0, f"plan={st_cleared['plan']} studied={len(st_cleared['studied'])}")
        check('planner returns to empty state with no upcoming list', '這天還沒有安排' in body(page) and '接下來的安排' not in body(page))

        section('Cloud bank, pilot question bank + AI generation')
        # Cloud-hosted bank: JSON + images come from /bank, no bundled atlas assets.
        page.goto(BASE + 'exams/q/115-chinese-3', wait_until='networkidle')
        page.wait_for_timeout(1400)
        res_urls = page.evaluate("() => performance.getEntriesByType('resource').map(e => e.name)")
        check('exam JSON bank is fetched from /bank JSON on startup', any('/bank/manifest.json' in u for u in res_urls) and any('/bank/curriculum.' in u for u in res_urls) and any('/bank/exams.' in u for u in res_urls), str([u for u in res_urls if '/bank/' in u])[:300])
        check('exam question image loads from /bank/img (not bundled assets)', any('/bank/img/' in u for u in res_urls) and not any('/assets/exams-atlas/' in u or '/assets/exams/' in u for u in res_urls), str([u for u in res_urls if '/bank/' in u])[:300])
        check('bank question route renders after hydration', '第 3 題' in body(page) and '原卷題目' in body(page), body(page)[:300])

        page.goto(BASE + 'quiz', wait_until='networkidle')
        page.wait_for_timeout(900)
        check('quiz setup links to my question bank', tid(page, 'go-mybank').count() == 1 and '自己出題或 AI 出題' in tid(page, 'go-mybank').inner_text(), body(page)[:300])
        tid(page, 'go-mybank').click()
        wait(page, 600)
        check('question bank route opens with empty state', url(page) == '/mybank' and tid(page, 'bank-empty').count() == 1 and tid(page, 'bank-hero').inner_text().find('0') >= 0, body(page)[:300])
        check('question bank is highlighted under quiz tab', page.evaluate("""() => { const el = document.querySelector('[data-testid="tab-quiz"]'); return !!el && el.innerHTML.includes('rgb(22, 78, 74)'); }"""))
        shot(page, 'bank-empty.png')

        # Manual question: validation, create
        tid(page, 'bank-add-manual').click()
        wait(page, 400)
        check('manual editor opens', '自己出題' in body(page) and tid(page, 'manual-question').count() == 1)
        tid(page, 'manual-save').click()
        wait(page, 250)
        check('manual editor validates empty question', tid(page, 'manual-error').count() == 1 and '請輸入題目' in tid(page, 'manual-error').inner_text())
        tid(page, 'manual-subject-math').click()
        tid(page, 'manual-topic').fill('七上 一元一次方程式')
        tid(page, 'manual-bank').fill('數學複習')
        tid(page, 'manual-question').fill('解方程式 2x + 3 = 11，x 是多少？')
        for i, opt in enumerate(['2', '3', '4', '5']):
            tid(page, f'manual-option-{i}').fill(opt)
        tid(page, 'manual-answer-2').click()
        tid(page, 'manual-explanation').fill('2x = 8，兩邊同除以 2 得 x = 4。')
        shot(page, 'bank-manual-editor.png')
        tid(page, 'manual-save').click()
        wait(page, 600)
        st_bank = state(page)
        manual_q = st_bank['customQuestions'][0]
        manual_id = manual_q['id']
        check('manual question saves to state (subject/bank/options/answer/explanation)', len(st_bank['customQuestions']) == 1 and manual_q['id'].startswith('cq') and manual_q['subjectId'] == 'math' and manual_q['topic'] == '七上 一元一次方程式' and manual_q['bank'] == '數學複習' and manual_q['options'] == ['2', '3', '4', '5'] and manual_q['answer'] == 2 and manual_q['source'] == 'manual' and manual_q['model'] == '' and '2x = 8' in manual_q['explanation'], str(manual_q))
        t = body(page)
        check('question card hides answer by default', f'bank-card-{manual_id}' in page.content() and '解方程式 2x + 3 = 11，x 是多少？' in t and '題庫・數學複習' in t and '點一下查看選項、答案與解析' in t and '七上 一元一次方程式' in t and '開始練習（1 題）' in t and '✓ 正確答案' not in t and '解析：' not in t, t[:700])
        tid(page, f'bank-reveal-{manual_id}').click()
        wait(page, 300)
        t = body(page)
        check('question card reveals answer and explanation after tap', 'C. 4　✓ 正確答案' in t and '解析：' in t and '2x = 8，兩邊同除以 2 得 x = 4。' in t and '收合答案與解析' in t, t[:600])
        tid(page, f'bank-reveal-{manual_id}').click()
        wait(page, 250)
        check('question card collapses answers again', '點一下查看選項、答案與解析' in body(page) and '✓ 正確答案' not in body(page) and '解析：' not in body(page), body(page)[:500])

        # Edit manual question
        first_created = manual_q['createdAt']
        tid(page, f'bank-edit-{manual_id}').click()
        wait(page, 400)
        check('edit sheet loads existing values', tid(page, 'manual-question').input_value() == '解方程式 2x + 3 = 11，x 是多少？' and tid(page, 'manual-option-2').input_value() == '4' and '編輯題目' in body(page))
        tid(page, 'manual-question').fill('解方程式 2x + 3 = 11，x 是多少？（編輯後）')
        tid(page, 'manual-answer-1').click()
        tid(page, 'manual-save').click()
        wait(page, 500)
        edited_manual = [q for q in state(page)['customQuestions'] if q['id'] == manual_id][0]
        check('manual edit updates content/answer and keeps createdAt', edited_manual['question'].endswith('（編輯後）') and edited_manual['answer'] == 1 and edited_manual['createdAt'] == first_created and edited_manual['updatedAt'] > first_created, str(edited_manual)[:300])

        # AI generation (mocked OpenAI-compatible endpoint)
        ai_mode = {'value': 'network-error'}
        ai_requests = []
        ai_content = json.dumps({'questions': [
            {
                'question': '下列哪一個數是質數？',
                'options': ['4', '7', '9', '15'],
                'answer': 'B',
                'explanation': '7 只有 **1 和 7** 兩個正因數，x^2 的係數是 1，故選 B。',
                'figure': {
                    'kind': 'diagram',
                    'width': 320,
                    'height': 96,
                    'alt': '數線標示 4、7、9、15 的位置',
                    'caption': '圖(一) 數線',
                    'elements': [
                        {'type': 'line', 'x1': 24, 'y1': 56, 'x2': 296, 'y2': 56, 'stroke': 'ink', 'strokeWidth': 2},
                        {'type': 'arrow', 'x1': 296, 'y1': 56, 'x2': 312, 'y2': 56, 'stroke': 'ink', 'strokeWidth': 2},
                        {'type': 'line', 'x1': 70, 'y1': 48, 'x2': 70, 'y2': 64, 'stroke': 'ink', 'strokeWidth': 1.5},
                        {'type': 'text', 'x': 70, 'y': 84, 'text': '4', 'size': 12, 'anchor': 'middle'},
                        {'type': 'line', 'x1': 140, 'y1': 48, 'x2': 140, 'y2': 64, 'stroke': 'blue', 'strokeWidth': 1.5},
                        {'type': 'text', 'x': 140, 'y': 84, 'text': '7', 'size': 12, 'anchor': 'middle', 'color': 'blue', 'bold': True},
                        {'type': 'line', 'x1': 190, 'y1': 48, 'x2': 190, 'y2': 64, 'stroke': 'ink', 'strokeWidth': 1.5},
                        {'type': 'text', 'x': 190, 'y': 84, 'text': '9', 'size': 12, 'anchor': 'middle'},
                        {'type': 'line', 'x1': 260, 'y1': 48, 'x2': 260, 'y2': 64, 'stroke': 'ink', 'strokeWidth': 1.5},
                        {'type': 'text', 'x': 260, 'y': 84, 'text': '15', 'size': 12, 'anchor': 'middle'},
                        {'type': 'polyline', 'points': [[24, 66], [296, 66]], 'closed': False, 'stroke': 'grid', 'strokeWidth': 1},
                    ],
                },
            },
            {'question': '若 3x = 12，則 x = ?', 'options': ['2', '3', '4', '6'], 'answer': 2, 'explanation': '兩邊同除以 3，得 x = 4，故選 C。'},
        ]}, ensure_ascii=False)
        long_ai_error = 'invalid api key：' + '請確認 API 金鑰是否正確，並檢查模型名稱、帳號額度與端點權限。' * 5
        cors_headers = {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'authorization, content-type',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
        }
        def ai_handler(route):
            req = route.request
            if req.method == 'OPTIONS':
                route.fulfill(status=204, headers=cors_headers)
                return
            ai_requests.append({'url': req.url, 'headers': req.headers, 'body': req.post_data or ''})
            if ai_mode['value'] == 'network-error':
                route.abort('failed')
            elif ai_mode['value'] == 'error':
                route.fulfill(status=401, headers=cors_headers, content_type='application/json', body=json.dumps({'error': {'message': long_ai_error, 'type': 'authentication_error', 'code': 'invalid_api_key'}}, ensure_ascii=False))
            else:
                content = ai_content
                if '【目前學習內容】' in (req.post_data or ''):
                    content = 'AI 助教回覆：**先移項**，再同除以 2，得到 x = 4。 $$\\frac{1}{2}$$'
                route.fulfill(status=200, headers=cors_headers, content_type='application/json', body=json.dumps({'choices': [{'message': {'content': content}}]}))
        page.route('**/chat/completions', ai_handler)

        tid(page, 'bank-open-ai').click()
        wait(page, 400)
        check('AI sheet opens with provider presets', tid(page, 'ai-base-url').count() == 1 and 'OpenAI 相容的 Chat Completions 端點' in body(page) and 'OpenAI' in body(page) and 'DeepSeek' in body(page) and 'Gemini' in body(page))
        tid(page, 'ai-provider-deepseek').click()
        wait(page, 200)
        check('provider preset fills endpoint and default model', tid(page, 'ai-base-url').input_value() == 'https://api.deepseek.com/chat/completions' and tid(page, 'ai-model').input_value() == 'deepseek-chat')
        tid(page, 'ai-key').fill('sk-e2e-test-key')
        check('AI sheet includes timeout input with default 90 seconds', tid(page, 'ai-timeout-input').count() == 1 and tid(page, 'ai-timeout-input').input_value() == '90' and '等待 AI 回應的最長時間（10–600 秒）' in body(page), body(page)[:500])
        check('AI sheet uses chapter picker instead of free-text scope', tid(page, 'ai-topic').count() == 0 and tid(page, 'ai-chapters-toggle').count() == 1 and '未選取章節' in tid(page, 'ai-chapters-toggle').inner_text(), body(page)[:500])
        tid(page, 'ai-chapters-toggle').click()
        wait(page, 250)
        check('AI chapter picker lists chapters of selected subject', tid(page, 'ai-chapters-panel').count() == 1 and tid(page, 'ai-chapter-math-7-1-1').count() == 1 and tid(page, 'ai-chapter-math-7-1-2').count() == 1 and '數與數線' in body(page), body(page)[:500])
        tid(page, 'ai-chapter-math-7-1-1').click()
        wait(page, 150)
        check('selecting an AI chapter updates scope summary', '已選 1 章：數與數線' in tid(page, 'ai-chapters-toggle').inner_text() and tid(page, 'ai-chapters-clear').count() == 1, tid(page, 'ai-chapters-toggle').inner_text())
        tid(page, 'ai-subject-english').click()
        wait(page, 250)
        check('AI chapter picker follows subject and resets selections', tid(page, 'ai-chapter-english-7-1-1').count() == 1 and tid(page, 'ai-chapter-math-7-1-1').count() == 0 and '未選取章節' in tid(page, 'ai-chapters-toggle').inner_text(), tid(page, 'ai-chapters-toggle').inner_text())
        tid(page, 'ai-subject-math').click()
        wait(page, 250)
        tid(page, 'ai-chapter-math-7-1-1').click()
        wait(page, 150)
        check('scope selection survives returning to the subject', '已選 1 章：數與數線' in tid(page, 'ai-chapters-toggle').inner_text(), tid(page, 'ai-chapters-toggle').inner_text())
        tid(page, 'ai-chapters-toggle').click()
        wait(page, 200)
        check('AI chapter picker collapses while keeping selection', tid(page, 'ai-chapters-panel').count() == 0 and '已選 1 章：數與數線' in tid(page, 'ai-chapters-toggle').inner_text(), tid(page, 'ai-chapters-toggle').inner_text())
        check('AI sheet includes custom numeric count input with default 3', tid(page, 'ai-count-input').count() == 1 and tid(page, 'ai-count-input').input_value() == '3' and '請 AI 出 3 題' in body(page), body(page)[:500])
        tid(page, 'ai-count-2').click()
        wait(page, 150)
        check('AI count preset fills custom input', tid(page, 'ai-count-input').input_value() == '2' and '請 AI 出 2 題' in body(page), tid(page, 'ai-count-input').input_value())
        tid(page, 'ai-difficulty-basic').click()
        tid(page, 'ai-count-input').fill('99')
        wait(page, 150)
        tid(page, 'ai-generate').click()
        wait(page, 300)
        check('AI custom count rejects values above max without API call', tid(page, 'ai-error').count() == 1 and '1–20' in tid(page, 'ai-error').inner_text() and len(ai_requests) == 0, tid(page, 'ai-error').inner_text() if tid(page, 'ai-error').count() else 'no error')
        tid(page, 'ai-count-input').fill('6')
        wait(page, 200)
        check('AI custom count updates generate button label', tid(page, 'ai-count-input').input_value() == '6' and '請 AI 出 6 題' in body(page) and tid(page, 'ai-error').count() == 0, body(page)[:500])
        tid(page, 'ai-timeout-input').fill('5')
        wait(page, 150)
        tid(page, 'ai-generate').click()
        wait(page, 300)
        check('AI timeout rejects values below min without API call', tid(page, 'ai-error').count() == 1 and '10–600' in tid(page, 'ai-error').inner_text() and len(ai_requests) == 0, tid(page, 'ai-error').inner_text() if tid(page, 'ai-error').count() else 'no error')
        tid(page, 'ai-timeout-input').fill('120')
        wait(page, 200)
        check('AI timeout accepts custom seconds and clears error', tid(page, 'ai-timeout-input').input_value() == '120' and tid(page, 'ai-error').count() == 0, tid(page, 'ai-timeout-input').input_value())
        check('AI sheet includes optional bank field', tid(page, 'ai-bank').count() == 1 and tid(page, 'ai-bank').input_value() == '' and '儲存到題庫' in body(page), body(page)[:600])
        tid(page, 'ai-bank').fill('AI 衝刺')
        check('AI sheet includes optional extra prompt field', tid(page, 'ai-extra-prompt').count() == 1 and '其他提示（選填）' in body(page) and '會附加到出題提示詞' in body(page), body(page)[:600])
        tid(page, 'ai-extra-figure-chip').click()
        wait(page, 150)
        check('AI extra figure chip fills a diagram request', '示意圖' in tid(page, 'ai-extra-prompt').input_value() and '附圖' in body(page), tid(page, 'ai-extra-prompt').input_value())
        tid(page, 'ai-extra-prompt').fill('多用生活情境題，並加強計算步驟')
        wait(page, 150)
        check('AI extra prompt shows character count', '已填' in body(page) and '/ 300 字' in body(page) and tid(page, 'ai-extra-prompt').input_value() == '多用生活情境題，並加強計算步驟', body(page)[:600])
        tid(page, 'ai-timeout-input').scroll_into_view_if_needed()
        wait(page, 150)
        shot(page, 'bank-ai-sheet.png')
        ai_mode['value'] = 'network-error'
        tid(page, 'ai-generate').click()
        wait(page, 900)
        net_ai_error = tid(page, 'ai-error').inner_text() if tid(page, 'ai-error').count() else ''
        check('AI network failure shows underlying fetch error, hint and endpoint', '無法連線到 AI 服務：' in net_ai_error and 'Failed to fetch' in net_ai_error and '請確認網路、API 端點網址' in net_ai_error and '請求端點：https://api.deepseek.com/chat/completions' in net_ai_error and len(state(page)['customQuestions']) == 1, net_ai_error)
        check('AI network failure offers expand toggle', tid(page, 'ai-error-toggle').count() == 1 and '展開完整錯誤訊息' in tid(page, 'ai-error-toggle').inner_text(), net_ai_error)
        net_collapsed_h = tid(page, 'ai-error-text').bounding_box()['height']
        tid(page, 'ai-error-toggle').click()
        wait(page, 200)
        net_expanded_h = tid(page, 'ai-error-text').bounding_box()['height']
        check('AI network failure expands to full message', '收合錯誤訊息' in tid(page, 'ai-error-toggle').inner_text() and net_expanded_h > net_collapsed_h and '請求端點：https://api.deepseek.com/chat/completions' in tid(page, 'ai-error-text').inner_text(), f'{net_collapsed_h}->{net_expanded_h}')
        ai_mode['value'] = 'error'
        tid(page, 'ai-generate').click()
        wait(page, 900)
        check('AI HTTP error is shown without adding questions', tid(page, 'ai-error').count() == 1 and 'HTTP 401' in tid(page, 'ai-error').inner_text() and 'invalid api key' in tid(page, 'ai-error').inner_text() and len(state(page)['customQuestions']) == 1, tid(page, 'ai-error').inner_text() if tid(page, 'ai-error').count() else 'no error box')
        check('AI HTTP error includes provider code/type', 'authentication_error' in tid(page, 'ai-error').inner_text() and 'invalid_api_key' in tid(page, 'ai-error').inner_text(), tid(page, 'ai-error').inner_text()[:300])
        check('AI long error offers expand toggle', tid(page, 'ai-error-toggle').count() == 1 and '展開完整錯誤訊息' in tid(page, 'ai-error-toggle').inner_text(), tid(page, 'ai-error-toggle').inner_text() if tid(page, 'ai-error-toggle').count() else 'no toggle')
        collapsed_ai_error_h = tid(page, 'ai-error-text').bounding_box()['height']
        tid(page, 'ai-error-toggle').click()
        wait(page, 250)
        expanded_ai_error_h = tid(page, 'ai-error-text').bounding_box()['height']
        check('AI error expands to show the complete message', '收合錯誤訊息' in tid(page, 'ai-error-toggle').inner_text() and expanded_ai_error_h > collapsed_ai_error_h and '端點權限' in tid(page, 'ai-error-text').inner_text(), f'height {collapsed_ai_error_h} -> {expanded_ai_error_h}')
        tid(page, 'ai-error-toggle').click()
        wait(page, 200)
        check('AI error can collapse again', '展開完整錯誤訊息' in tid(page, 'ai-error-toggle').inner_text() and tid(page, 'ai-error-text').bounding_box()['height'] == collapsed_ai_error_h, tid(page, 'ai-error-toggle').inner_text())
        check('AI request uses custom count, selected chapter scope, model, bearer key and prompt scope', len(ai_requests) == 2 and json.loads(ai_requests[1]['body'])['model'] == 'deepseek-chat' and ai_requests[1]['headers'].get('authorization') == 'Bearer sk-e2e-test-key' and '範圍／主題：數與數線' in ai_requests[1]['body'] and '科目：數學' in ai_requests[1]['body'] and '難度：基礎' in ai_requests[1]['body'] and '題數：6' in ai_requests[1]['body'] and '其他提示：多用生活情境題，並加強計算步驟' in ai_requests[1]['body'] and 'polyline' in ai_requests[1]['body'] and 'figure' in ai_requests[1]['body'] and 'diagram' in ai_requests[1]['body'] and '不要使用 Markdown' in ai_requests[1]['body'] and 'LaTeX' in ai_requests[1]['body'] and '七年級 因數與倍數' not in ai_requests[1]['body'], str(ai_requests[1])[:400])
        # The mocked 401 and aborted network request intentionally test error handling.
        logs = [l for l in logs if not ('Failed to load resource' in l and ('401' in l or 'ERR_FAILED' in l))]

        ai_mode['value'] = 'ok'
        tid(page, 'ai-generate').click()
        wait(page, 1300)
        st_ai = state(page)
        ai_qs = [q for q in st_ai['customQuestions'] if q.get('source') == 'ai']
        check('AI prompt includes custom extra instructions in successful request', len(ai_requests) == 3 and '其他提示：多用生活情境題，並加強計算步驟' in json.loads(ai_requests[2]['body'])['messages'][1]['content'], str(len(ai_requests)))
        check('AI questions parsed, validated and saved from mocked response', len(ai_qs) == 2 and all(q['subjectId'] == 'math' and q['model'] == 'deepseek-chat' and q['topic'] == '數與數線' for q in ai_qs) and sorted(q['answer'] for q in ai_qs) == [1, 2], str(ai_qs)[:500])
        ai_expl = next(q['explanation'] for q in ai_qs if q['question'].startswith('下列哪一個數'))
        check('AI question text strips Markdown and LaTeX', ai_expl == '7 只有 1 和 7 兩個正因數，x² 的係數是 1，故選 B。' and '**' not in ai_expl and '^2' not in ai_expl and not any('$' in o or '`' in o or '*' in o for q in ai_qs for o in q['options']), ai_expl)
        check('AI questions assigned to chosen local bank', all(q.get('bank') == 'AI 衝刺' for q in ai_qs), str([(q.get('id'), q.get('bank')) for q in ai_qs]))
        check('AI answers mapped from letter B and numeric 2', any(q['answer'] == 1 and q['question'].startswith('下列哪一個數') for q in ai_qs) and any(q['answer'] == 2 and q['question'].startswith('若 3x') for q in ai_qs), str([(q['answer'], q['question'][:16]) for q in ai_qs]))
        figure_q = [q for q in ai_qs if q['question'].startswith('下列哪一個數')][0]
        check('AI question figure parsed, sanitized and saved in state', figure_q.get('figure', {}).get('kind') == 'diagram' and figure_q['figure'].get('width') == 320 and len(figure_q['figure'].get('elements', [])) == 11 and any(e.get('text') == '7' for e in figure_q['figure']['elements']) and any(e.get('type') == 'polyline' and e.get('points') == [{'x': 24, 'y': 66}, {'x': 296, 'y': 66}] for e in figure_q['figure']['elements']) and 'figure' not in [q for q in ai_qs if q['question'].startswith('若 3x')][0], str(figure_q.get('figure'))[:400])
        check('AI question with figure renders in question bank card', page.locator('[data-testid^="bank-card-"] [data-testid="question-figure"]').count() == 1 and page.locator('[data-testid^="bank-card-"] [data-testid="question-figure"] svg').count() >= 1 and '圖(一) 數線' in body(page) and '附圖' in body(page), body(page)[:700])
        ai_pref = json.loads(page.evaluate("() => localStorage.getItem('capreview.ai.v1')"))
        check('AI provider config saved locally (not in synced state)', ai_pref == {'provider': 'deepseek', 'baseUrl': 'https://api.deepseek.com/chat/completions', 'model': 'deepseek-chat', 'apiKey': 'sk-e2e-test-key', 'timeoutSec': 120} and 'aiConfig' not in st_ai, str(ai_pref))
        check('AI modal closed and bank shows 3 questions', 'ai-error' not in body(page) and '3' in tid(page, 'bank-hero').inner_text() and '開始練習（3 題）' in body(page) and 'AI・deepseek-chat' in body(page), body(page)[:500])
        shot(page, 'bank-filled.png')

        # Question-bank (deck) filters + progress bar
        check('question bank starts with empty progress bar', page.locator('[data-testid^="bank-card-"]').count() == 3 and tid(page, 'bank-progress-percent').inner_text().strip() == '0%' and '已寫 0/3 題' in tid(page, 'bank-progress-stats').inner_text() and '正確率 0%' in tid(page, 'bank-progress-stats').inner_text() and '全部題庫進度' in body(page), body(page)[:700])
        check('bank filter chips show created local decks', tid(page, 'bank-deck-all').count() == 1 and tid(page, 'bank-deck-0').count() == 1 and tid(page, 'bank-deck-1').count() == 1 and 'AI 衝刺' in tid(page, 'bank-deck-0').inner_text() and '數學複習' in tid(page, 'bank-deck-1').inner_text(), tid(page, 'bank-deck-0').inner_text() + ' / ' + tid(page, 'bank-deck-1').inner_text())
        tid(page, 'bank-deck-0').click()
        wait(page, 300)
        t_deck = body(page)
        check('bank filter shows only that deck and updates progress scope', page.locator('[data-testid^="bank-card-"]').count() == 2 and 'AI・deepseek-chat' in t_deck and '解方程式 2x + 3 = 11' not in t_deck and '「AI 衝刺」進度' in t_deck and '開始練習・「AI 衝刺」（2 題）' in t_deck, t_deck[:700])
        tid(page, 'bank-deck-1').click()
        wait(page, 250)
        t_deck = body(page)
        check('bank filter switches to another deck', page.locator('[data-testid^="bank-card-"]').count() == 1 and '解方程式 2x + 3 = 11' in t_deck and 'AI・deepseek-chat' not in t_deck and '「數學複習」進度' in t_deck and '開始練習・「數學複習」（1 題）' in t_deck, t_deck[:700])
        tid(page, 'bank-deck-0').click()
        wait(page, 200)
        tid(page, 'bank-filter-english').click()
        wait(page, 250)
        t_deck = body(page)
        check('subject and bank filters combine', tid(page, 'bank-filter-empty').count() == 1 and '英文・「AI 衝刺」還沒有題目' in tid(page, 'bank-filter-empty').inner_text(), t_deck[:600])
        tid(page, 'bank-filter-all').click()
        wait(page, 200)
        tid(page, 'bank-deck-all').click()
        wait(page, 250)
        check('clearing bank/subject filters restores all questions', page.locator('[data-testid^="bank-card-"]').count() == 3 and '開始練習（3 題）' in body(page) and '全部題庫進度' in body(page), body(page)[:600])

        # Selection interface: batch move questions into a new or existing offline bank
        tid(page, 'bank-select-toggle').click()
        wait(page, 300)
        t_sel = body(page)
        check('selection mode shows bulk toolbar and per-question selectors', tid(page, 'bank-select-bar').count() == 1 and '已選 0 題' in tid(page, 'bank-selected-count').inner_text() and page.locator('[data-testid^="bank-select-cq"]:visible').count() == 3 and tid(page, f'bank-edit-{manual_id}').count() == 0 and '結束選取' in t_sel, t_sel[:700])
        tid(page, f'bank-select-{manual_id}').click()
        wait(page, 200)
        check('selecting a question updates the selected count', '已選 1 題' in tid(page, 'bank-selected-count').inner_text() and '已選取' in tid(page, f'bank-select-{manual_id}').inner_text(), tid(page, 'bank-selected-count').inner_text())
        tid(page, 'bank-bulk-open').click()
        wait(page, 350)
        check('bulk bank sheet opens with target preview', tid(page, 'bulk-bank-input').count() == 1 and '目標題庫：未分類・1 題' in tid(page, 'bulk-preview').inner_text(), body(page)[:500])
        tid(page, 'bulk-bank-input').fill('段考複習')
        wait(page, 200)
        check('typing a new bank updates the bulk preview', '目標題庫：段考複習・1 題' in tid(page, 'bulk-preview').inner_text(), tid(page, 'bulk-preview').inner_text())
        shot(page, 'bank-bulk-assign.png')
        tid(page, 'bulk-save').click()
        wait(page, 600)
        st_bulk = state(page)
        moved_q = [q for q in st_bulk['customQuestions'] if q['id'] == manual_id][0]
        check('bulk assign moves the selected question into a new offline bank', moved_q.get('bank') == '段考複習' and '已將 1 題放進題庫「段考複習」' in body(page) and page.locator('[data-testid^="bank-card-"]').count() == 1 and '題庫・段考複習' in body(page) and tid(page, 'bank-select-bar').count() == 0, body(page)[:800])
        tid(page, 'bank-select-toggle').click()
        wait(page, 250)
        tid(page, 'bank-select-all').click()
        wait(page, 200)
        check('select-all picks every question in the current filter', '已選 1 題' in tid(page, 'bank-selected-count').inner_text(), tid(page, 'bank-selected-count').inner_text())
        tid(page, 'bank-bulk-open').click()
        wait(page, 350)
        page.locator('[data-testid^="bulk-bank-pick-"]:visible').filter(has_text='AI 衝刺').first.click()
        wait(page, 200)
        check('choosing an existing bank chip updates the bulk preview', '目標題庫：AI 衝刺・1 題' in tid(page, 'bulk-preview').inner_text(), tid(page, 'bulk-preview').inner_text())
        tid(page, 'bulk-save').click()
        wait(page, 600)
        st_bulk2 = state(page)
        merged_q = [q for q in st_bulk2['customQuestions'] if q['id'] == manual_id][0]
        check('bulk assign moves the question into an existing bank with its new peers', merged_q.get('bank') == 'AI 衝刺' and '已將 1 題放進題庫「AI 衝刺」' in body(page) and page.locator('[data-testid^="bank-card-"]').count() == 3 and '題庫・AI 衝刺' in body(page), body(page)[:700])
        tid(page, 'bank-select-toggle').click()
        wait(page, 250)
        tid(page, f'bank-select-{manual_id}').click()
        wait(page, 200)
        check('individual selection works among multiple visible bank questions', '已選 1 題' in tid(page, 'bank-selected-count').inner_text(), tid(page, 'bank-selected-count').inner_text())
        tid(page, 'bank-bulk-open').click()
        wait(page, 350)
        tid(page, 'bulk-bank-input').fill('數學複習')
        wait(page, 200)
        tid(page, 'bulk-save').click()
        wait(page, 600)
        st_bulk3 = state(page)
        restored_q = [q for q in st_bulk3['customQuestions'] if q['id'] == manual_id][0]
        check('bulk assign can restore a question into its original bank name', restored_q.get('bank') == '數學複習' and '已將 1 題放進題庫「數學複習」' in body(page) and page.locator('[data-testid^="bank-card-"]').count() == 1 and '題庫・數學複習' in body(page), body(page)[:700])
        tid(page, 'bank-deck-all').click()
        wait(page, 300)
        check('bulk selection exits and restores the full bank after moving', tid(page, 'bank-select-bar').count() == 0 and page.locator('[data-testid^="bank-card-"]').count() == 3 and '開始練習（3 題）' in body(page) and page.locator('[data-testid^="bank-deck-"]:visible').filter(has_text='段考複習').count() == 0 and page.locator('[data-testid^="bank-deck-"]:visible').filter(has_text='AI 衝刺').count() == 1, body(page)[:700])

        # Manage local question banks: rename or delete (questions kept)
        check('local bank manager entry is available', tid(page, 'bank-manage-open').count() == 1)
        tid(page, 'bank-manage-open').click()
        wait(page, 350)
        t_manage = body(page)
        check('bank manager lists local banks with question counts', tid(page, 'bank-manage-sheet').count() == 1 and '管理題庫' in t_manage and 'AI 衝刺' in tid(page, 'bank-manage-row-0').inner_text() and '2 題' in tid(page, 'bank-manage-row-0').inner_text() and '數學複習' in tid(page, 'bank-manage-row-1').inner_text() and '1 題' in tid(page, 'bank-manage-row-1').inner_text(), t_manage[:600])
        tid(page, 'bank-manage-edit-1').click()
        wait(page, 250)
        check('bank rename editor is prefilled', tid(page, 'bank-rename-input').input_value() == '數學複習' and '編輯題庫名稱' in body(page) and '「數學複習」共 1 題' in body(page), body(page)[:500])
        tid(page, 'bank-rename-input').fill('')
        tid(page, 'bank-rename-save').click()
        wait(page, 200)
        check('bank rename validates empty name', tid(page, 'bank-rename-error').count() == 1 and '請輸入題庫名稱' in tid(page, 'bank-rename-error').inner_text())
        tid(page, 'bank-rename-input').fill('段考複習')
        tid(page, 'bank-rename-save').click()
        wait(page, 500)
        st_rename = state(page)
        renamed_q = [q for q in st_rename['customQuestions'] if q['id'] == manual_id][0]
        check('renaming a bank updates all its questions', renamed_q.get('bank') == '段考複習' and '已將題庫「數學複習」改名為「段考複習」（1 題）' in body(page) and tid(page, 'bank-manage-row-1').count() == 1 and '段考複習' in tid(page, 'bank-manage-row-1').inner_text(), str(renamed_q)[:260])
        tid(page, 'bank-manage-edit-0').click()
        wait(page, 200)
        tid(page, 'bank-rename-input').fill('段考複習')
        tid(page, 'bank-rename-save').click()
        wait(page, 200)
        check('bank rename rejects duplicate local bank name', tid(page, 'bank-rename-error').count() == 1 and '已有同名題庫' in tid(page, 'bank-rename-error').inner_text(), body(page)[:500])
        tid(page, 'bank-rename-cancel').click()
        wait(page, 200)
        check('rename cancel returns to manager list', tid(page, 'bank-rename-input').count() == 0 and tid(page, 'bank-manage-row-0').count() == 1 and tid(page, 'bank-manage-row-1').count() == 1)
        shot(page, 'bank-manage.png')
        tid(page, 'bank-manage-delete-1').click()
        wait(page, 250)
        check('bank delete confirmation explains questions are kept', tid(page, 'bank-delete-bank-prompt').count() == 1 and '段考複習' in tid(page, 'bank-delete-bank-prompt').inner_text() and '1 題會保留' in tid(page, 'bank-delete-bank-prompt').inner_text() and '未分類' in tid(page, 'bank-delete-bank-prompt').inner_text(), tid(page, 'bank-delete-bank-prompt').inner_text())
        tid(page, 'bank-delete-bank-cancel').click()
        wait(page, 200)
        check('bank delete cancel keeps the bank', tid(page, 'bank-manage-row-1').count() == 1 and '段考複習' in tid(page, 'bank-manage-row-1').inner_text())
        tid(page, 'bank-manage-delete-1').click()
        wait(page, 200)
        tid(page, 'bank-delete-bank-confirm').click()
        wait(page, 500)
        st_delbank = state(page)
        kept_q = [q for q in st_delbank['customQuestions'] if q['id'] == manual_id][0]
        check('deleting a bank keeps its questions in unclassified', kept_q.get('deleted') is not True and kept_q.get('bank') in (None, '') and '已刪除題庫「段考複習」，1 題已保留並移到未分類' in body(page) and tid(page, 'bank-manage-row-1').count() == 0 and page.locator('[data-testid^="bank-manage-row-"]').filter(has_text='段考複習').count() == 0, str(kept_q)[:260])
        tid(page, 'bank-manage-close').click()
        wait(page, 300)
        check('deleted bank chip disappears and question stays in my bank', page.locator('[data-testid^="bank-card-"]').count() == 3 and page.locator('[data-testid^="bank-deck-"]:visible').filter(has_text='段考複習').count() == 0 and page.locator('[data-testid^="bank-deck-"]:visible').filter(has_text='未分類').count() == 1 and '1' in page.locator('[data-testid^="bank-deck-"]:visible').filter(has_text='未分類').first.inner_text(), body(page)[:700])
        tid(page, f'bank-edit-{manual_id}').click()
        wait(page, 350)
        tid(page, 'manual-bank').fill('數學複習')
        tid(page, 'manual-save').click()
        wait(page, 500)
        restored_bank_q = [q for q in state(page)['customQuestions'] if q['id'] == manual_id][0]
        check('restoring the bank name after delete works', restored_bank_q.get('bank') == '數學複習' and page.locator('[data-testid^="bank-deck-"]:visible').filter(has_text='數學複習').count() == 1 and page.locator('[data-testid^="bank-card-"]').count() == 3, body(page)[:600])

        # Filter by subject
        tid(page, 'bank-filter-english').click()
        wait(page, 300)
        check('subject filter shows empty message for english', tid(page, 'bank-filter-empty').count() == 1 and '英語文還沒有自訂題目' in body(page))
        tid(page, 'bank-filter-all').click()
        wait(page, 300)

        # Practice all custom questions: first wrong, remaining correct
        tid(page, 'bank-start-practice').click()
        wait(page, 900)
        st_start = state(page)
        check('bank practice starts from /quiz/run?from=bank with 3 custom items', url(page) == '/quiz/run?from=bank' and st_start['session']['scopeLabel'] == '我的題庫・3 題' and len(st_start['session']['items']) == 3 and all(it['quizId'].startswith('custom-cq') for it in st_start['session']['items']) and st_start['session']['retrySpec']['kind'] == 'custom', str(st_start['session'])[:400])
        figure_seen_quiz = page.locator('[data-testid="question-figure"]').count() >= 1
        run_body = body(page)
        check('custom quiz shows subject and 我的題庫/自訂題目 tags', '數學' in run_body and '我的題庫' in run_body and '自訂題目' in run_body and '1 / 3' in run_body, run_body[:400])
        shot(page, 'bank-practice.png')

        first_item = st_start['session']['items'][0]
        first_qid = first_item['quizId']
        first_q = [q for q in st_start['customQuestions'] if 'custom-' + q['id'] == first_qid][0]
        wrong_disp = (first_item['order'].index(first_q['answer']) + 1) % 4
        tid(page, f'opt-{wrong_disp}').click()
        wait(page, 600)
        st_ans = state(page)
        first_order = next(it['order'] for it in st_ans['session']['items'] if it['quizId'] == first_qid)
        display_answer = 'ABCD'[first_order.index(first_q['answer'])]
        expected_exp = first_q['explanation']
        if '故選 ' in expected_exp:
            expected_exp = expected_exp.replace(f"故選 {'ABCD'[first_q['answer']]}", f'故選 {display_answer}')
        check('wrong custom answer records wrongbook and shows remapped explanation', st_ans['wrong'].get(first_qid, {}).get('wrongCount') == 1 and '答錯了' in body(page) and f'正確答案是 {display_answer}' in body(page) and expected_exp in body(page), f'answer={display_answer} exp={expected_exp} {body(page)[:400]}')
        tid(page, 'next-question').click()
        wait(page, 600)
        figure_seen_quiz = figure_seen_quiz or page.locator('[data-testid="question-figure"]').count() >= 1
        for _ in range(2):
            st_step = state(page)
            item = st_step['session']['items'][st_step['session']['index']]
            cq = [q for q in st_step['customQuestions'] if 'custom-' + q['id'] == item['quizId']][0]
            correct_disp = item['order'].index(cq['answer'])
            tid(page, f'opt-{correct_disp}').click()
            wait(page, 550)
            figure_seen_quiz = figure_seen_quiz or page.locator('[data-testid="question-figure"]').count() >= 1
            tid(page, 'next-question').click()
            wait(page, 700)
        check('custom quiz renders the AI question diagram', figure_seen_quiz)
        st_done = state(page)
        rec_done = st_done['history'][0]
        check('custom quiz finishes with 2/3 result and custom retrySpec', url(page).startswith('/result/') and rec_done['total'] == 3 and rec_done['correct'] == 2 and rec_done['scopeLabel'] == '我的題庫・3 題' and rec_done['retrySpec']['kind'] == 'custom' and len(rec_done['retrySpec']['questionIds']) == 3, str(rec_done)[:400])
        t = body(page)
        check('result page shows 2 / 3 and custom wrong card without chapter crash', '2 / 3' in t and '我的題庫・3 題' in t and st_done['wrong'].get(first_qid, {}).get('wrongCount') == 1, t[:600])
        wrong_card = tid(page, f'result-wrong-{first_qid}')
        check('custom wrong card shows 自訂題目 and no broken chapter link', wrong_card.count() == 1 and '自訂題目' in wrong_card.inner_text() and first_q['explanation'] in wrong_card.inner_text(), wrong_card.inner_text()[:300] if wrong_card.count() else 'missing')
        shot(page, 'bank-result.png')

        # Retry from result rebuilds the custom scope
        tid(page, 'retry-record').click()
        wait(page, 800)
        st_retry = state(page)
        check('retry custom quiz uses from=bank and same 3 questions', url(page) == '/quiz/run?from=bank' and st_retry['session']['scopeLabel'] == '我的題庫・3 題' and len(st_retry['session']['items']) == 3 and all(it['quizId'].startswith('custom-cq') for it in st_retry['session']['items']))

        # Back to bank: filter, then delete manual question (cancel then confirm)
        page.goto(BASE + 'mybank', wait_until='networkidle')
        page.wait_for_timeout(1100)
        t_prog = body(page)
        fill_box = tid(page, 'bank-progress-fill').bounding_box()
        track_box = tid(page, 'bank-progress-track').bounding_box()
        bar_ratio = (fill_box['width'] / track_box['width']) if fill_box and track_box and track_box['width'] else 0
        check('question bank progress fills according to answered accuracy', tid(page, 'bank-progress-percent').inner_text().strip() == '67%' and '已寫 3/3 題' in tid(page, 'bank-progress-stats').inner_text() and '正確率 67%' in tid(page, 'bank-progress-stats').inner_text() and 0.6 < bar_ratio < 0.74, f'ratio={bar_ratio:.3f} stats={tid(page, "bank-progress-stats").inner_text()}')
        tid(page, f'bank-filter-math').click()
        wait(page, 250)
        tid(page, f'bank-delete-{manual_id}').click()
        wait(page, 350)
        check('delete sheet appears for manual question', '刪除這道題目？' in body(page) and '解方程式 2x + 3 = 11' in body(page))
        tid(page, 'bank-delete-cancel').click()
        wait(page, 300)
        check('delete cancel keeps manual question', any(q['id'] == manual_id and not q.get('deleted') for q in state(page)['customQuestions']))
        tid(page, f'bank-delete-{manual_id}').click()
        wait(page, 300)
        tid(page, 'bank-delete-confirm').click()
        wait(page, 500)
        st_del = state(page)
        removed_q = [q for q in st_del['customQuestions'] if q['id'] == manual_id][0]
        check('delete confirm soft-deletes manual question and keeps 2 AI questions', removed_q.get('deleted') is True and len([q for q in st_del['customQuestions'] if not q.get('deleted')]) == 2 and '開始練習・數學（2 題）' in body(page), str(removed_q)[:240])
        tid(page, 'bank-filter-english').click()
        wait(page, 250)
        check('filter empty state for english after delete', tid(page, 'bank-filter-empty').count() == 1 and '英語文還沒有自訂題目' in body(page))
        tid(page, 'bank-filter-all').click()
        wait(page, 250)
        # Chapter quiz automatically includes same-subject active custom questions.
        page.goto(BASE + 'chapter/math-7-1-1', wait_until='networkidle')
        page.wait_for_timeout(1100)
        t_ch = body(page)
        check('chapter page shows same-subject custom question notice', tid(page, 'chapter-custom-info').count() == 1 and '2 題自訂題目' in tid(page, 'chapter-custom-info').inner_text(), t_ch[:600])
        check('chapter quiz button includes custom questions', '本章＋自訂（6 題）' in t_ch, t_ch[:800])
        tid(page, 'start-chapter-quiz').click()
        wait(page, 800)
        st_custom_ch = state(page)
        sc = st_custom_ch['session']
        active_math_custom = ['custom-' + q['id'] for q in st_custom_ch['customQuestions'] if not q.get('deleted') and q.get('subjectId') == 'math']
        chapter_ids = [f'math-7-1-1-q{i}' for i in range(1, 5)]
        session_ids = [it['quizId'] for it in (sc['items'] if sc else [])]
        check('chapter quiz starts with chapter + same-subject custom questions', url(page) == '/quiz/run' and sc is not None and len(session_ids) == 6 and sc['count'] == 6 and all(cid in session_ids for cid in chapter_ids) and all(cid in session_ids for cid in active_math_custom) and sc['scopeLabel'].endswith('（含自訂）') and sc['scopeLabel'].startswith('數學・七上・'), str(sc)[:700])
        check('chapter quiz retrySpec records custom question ids', sc is not None and sc['retrySpec'].get('kind') == 'chapter' and sc['retrySpec'].get('chapterId') == 'math-7-1-1' and sc['retrySpec'].get('examCount') == 0 and sorted(sc['retrySpec'].get('customIds') or []) == sorted(active_math_custom), str(sc['retrySpec'] if sc else None))
        # Quiz notes: write/edit during a quiz, then view/manage under My -> Quiz notes.
        note_session_id = sc['id']
        tid(page, 'quiz-open-note').click()
        wait(page, 350)
        check('quiz note sheet opens from run header', tid(page, 'quiz-note-input').count() == 1 and '只儲存在這台裝置' in body(page), body(page)[:600])
        tid(page, 'quiz-note-save').click()
        wait(page, 250)
        check('empty quiz note shows validation error', tid(page, 'quiz-note-error').count() == 1 and '請先輸入筆記內容' in tid(page, 'quiz-note-error').inner_text(), body(page)[:400])
        tid(page, 'quiz-note-input').fill('先判斷單位，再進行換算')
        tid(page, 'quiz-note-save').click()
        wait(page, 500)
        saved_notes = json.loads(page.evaluate("() => localStorage.getItem('capreview.notes.v1') || '[]'"))
        check('quiz note saved locally with session context', len(saved_notes) == 1 and saved_notes[0]['text'] == '先判斷單位，再進行換算' and saved_notes[0]['sessionId'] == note_session_id and saved_notes[0]['title'] == sc['scopeLabel'] and tid(page, 'quiz-note-input').count() == 0, str(saved_notes)[:500])
        tid(page, 'quiz-open-note').click()
        wait(page, 350)
        check('reopening quiz note restores saved text', tid(page, 'quiz-note-input').input_value() == '先判斷單位，再進行換算')
        tid(page, 'quiz-note-input').fill('先判斷單位，再進行換算（已複習）')
        tid(page, 'quiz-note-save').click()
        wait(page, 500)
        saved_notes = json.loads(page.evaluate("() => localStorage.getItem('capreview.notes.v1') || '[]'"))
        check('editing same quiz session updates the note instead of duplicating', len(saved_notes) == 1 and saved_notes[0]['text'] == '先判斷單位，再進行換算（已複習）', str(saved_notes)[:500])

        # My page shows the question-bank shortcut with count
        page.goto(BASE + 'me', wait_until='networkidle')
        page.wait_for_timeout(1000)
        check('me page lists my question bank with active count', tid(page, 'menu-mybank').count() == 1 and '我的題庫與 AI 出題' in body(page) and tid(page, 'menu-mybank').inner_text().find('2') >= 0, tid(page, 'menu-mybank').inner_text() if tid(page, 'menu-mybank').count() else 'missing')
        check('me page shows quiz notes menu with count', tid(page, 'menu-notes').count() == 1 and '測驗筆記' in tid(page, 'menu-notes').inner_text() and '1' in tid(page, 'menu-notes').inner_text(), tid(page, 'menu-notes').inner_text() if tid(page, 'menu-notes').count() else 'none')
        tid(page, 'menu-notes').click()
        page.wait_for_selector('[data-testid^="note-card-"]', timeout=10000)
        wait(page, 400)
        check('notes page lists the quiz note from My tab', url(page) == '/notes' and '先判斷單位，再進行換算（已複習）' in body(page) and f"note-card-{saved_notes[0]['id']}" in page.content(), body(page)[:700])
        tid(page, 'notes-add').click()
        wait(page, 350)
        tid(page, 'note-editor-save').click()
        wait(page, 250)
        check('notes editor validates empty text', tid(page, 'note-editor-error').count() == 1 and '請輸入筆記內容' in tid(page, 'note-editor-error').inner_text(), body(page)[:400])
        tid(page, 'note-title-input').fill('會考數學提醒')
        tid(page, 'note-text-input').fill('先看題目問什麼，再檢查選項。')
        tid(page, 'note-editor-save').click()
        wait(page, 500)
        notes_two = json.loads(page.evaluate("() => localStorage.getItem('capreview.notes.v1') || '[]'"))
        manual_note = next((n for n in notes_two if n.get('sessionId') == ''), None)
        quiz_note = next((n for n in notes_two if n.get('sessionId') == note_session_id), None)
        check('manual note added from notes page', len(notes_two) == 2 and manual_note is not None and manual_note['title'] == '會考數學提醒' and '先看題目問什麼' in manual_note['text'] and '會考數學提醒' in body(page), str(notes_two)[:600])
        tid(page, f"note-edit-{quiz_note['id']}").click()
        wait(page, 350)
        tid(page, 'note-text-input').fill('從筆記頁修改的測驗筆記')
        tid(page, 'note-editor-save').click()
        wait(page, 500)
        notes_edited = json.loads(page.evaluate("() => localStorage.getItem('capreview.notes.v1') || '[]'"))
        edited_quiz_note = next((n for n in notes_edited if n.get('sessionId') == note_session_id), None)
        check('editing quiz note from notes page persists', edited_quiz_note is not None and edited_quiz_note['text'] == '從筆記頁修改的測驗筆記' and '從筆記頁修改的測驗筆記' in body(page), str(notes_edited)[:600])
        tid(page, f"note-delete-{manual_note['id']}").click()
        wait(page, 300)
        check('deleting a note asks for confirmation', '刪除這則測驗筆記？' in body(page) and tid(page, 'note-delete-confirm').count() == 1, body(page)[:400])
        tid(page, 'note-delete-cancel').click()
        wait(page, 250)
        check('delete cancel keeps the manual note', len(json.loads(page.evaluate("() => localStorage.getItem('capreview.notes.v1') || '[]'"))) == 2)
        tid(page, f"note-delete-{manual_note['id']}").click()
        wait(page, 250)
        tid(page, 'note-delete-confirm').click()
        wait(page, 500)
        notes_final = json.loads(page.evaluate("() => localStorage.getItem('capreview.notes.v1') || '[]'"))
        check('delete confirm removes only the selected note', len(notes_final) == 1 and notes_final[0]['sessionId'] == note_session_id and '先看題目問什麼' not in body(page), str(notes_final)[:500])

        section('AI settings + Ask AI during review and quiz')
        page.goto(BASE + 'me', wait_until='networkidle')
        wait(page, 700)
        check('me shows AI settings menu entry', tid(page, 'menu-ai-settings').count() == 1 and 'AI 設定（模型與金鑰）' in body(page))
        tid(page, 'menu-ai-settings').click()
        wait(page, 500)
        check('AI settings page opens with saved provider and model', url(page) == '/ai-settings' and tid(page, 'ai-settings-provider-deepseek').count() == 1 and 'AI 問答與出題設定' in body(page) and 'DeepSeek・deepseek-chat' in tid(page, 'ai-settings-status').inner_text() and 'API 金鑰已填寫' in tid(page, 'ai-settings-status').inner_text(), body(page)[:500])
        tid(page, 'ai-settings-key').fill('')
        wait(page, 150)
        tid(page, 'ai-settings-save').click()
        wait(page, 300)
        check('AI settings rejects missing API key', tid(page, 'ai-settings-error').count() == 1 and '請填寫 API 金鑰' in tid(page, 'ai-settings-error').inner_text(), body(page)[:400])
        tid(page, 'ai-settings-model-chip-1').click()
        wait(page, 150)
        tid(page, 'ai-settings-key').fill('sk-e2e-ask-key')
        tid(page, 'ai-settings-timeout').fill('180')
        wait(page, 150)
        tid(page, 'ai-settings-toggle-key').click()
        wait(page, 120)
        check('AI settings model chip updates model and key can be revealed', tid(page, 'ai-settings-model').input_value() == 'deepseek-reasoner' and tid(page, 'ai-settings-key').get_attribute('type') != 'password' and '隱藏' in tid(page, 'ai-settings-toggle-key').inner_text())
        tid(page, 'ai-settings-toggle-key').click()
        wait(page, 120)
        tid(page, 'ai-settings-save').click()
        wait(page, 400)
        saved_ai = json.loads(page.evaluate("() => localStorage.getItem('capreview.ai.v1')"))
        check('AI settings saves selected model, key and timeout locally', saved_ai == {'provider': 'deepseek', 'baseUrl': 'https://api.deepseek.com/chat/completions', 'model': 'deepseek-reasoner', 'apiKey': 'sk-e2e-ask-key', 'timeoutSec': 180} and tid(page, 'ai-settings-error').count() == 0 and '已儲存 AI 設定' in body(page), str(saved_ai))
        shot(page, 'ai-settings.png')

        page.goto(BASE + 'chapter/math-7-1-1', wait_until='networkidle')
        wait(page, 900)
        check('chapter review shows Ask AI entry points', tid(page, 'chapter-open-ai').count() == 1 and tid(page, 'chapter-ask-ai-cta').count() == 1 and '問 AI 助教' in body(page))
        tid(page, 'chapter-ask-ai-cta').click()
        wait(page, 500)
        sheet_text = tid(page, 'ask-ai-sheet').inner_text()
        check('review Ask AI sheet opens with model and review context', tid(page, 'ask-ai-sheet').count() == 1 and '複習中' in sheet_text and 'DeepSeek・deepseek-reasoner' in sheet_text and '已附上本章摘要' in sheet_text, sheet_text[:400])
        tid(page, 'ask-ai-suggestion-0').click()
        wait(page, 150)
        check('review Ask AI suggestion fills the input', len(tid(page, 'ask-ai-input').input_value()) > 0)
        tid(page, 'ask-ai-input').fill('為什麼要兩邊同除以 2？')
        before_ask = len(ai_requests)
        tid(page, 'ask-ai-send').click()
        wait(page, 950)
        req_review = ai_requests[-1] if len(ai_requests) > before_ask else None
        review_body = json.loads(req_review['body']) if req_review else {}
        review_system = review_body.get('messages', [{}])[0].get('content', '') if review_body else ''
        check('review Ask AI sends chapter context, selected model and key', len(ai_requests) == before_ask + 1 and req_review and review_body.get('model') == 'deepseek-reasoner' and req_review['headers'].get('authorization') == 'Bearer sk-e2e-ask-key' and '模式：章節複習' in review_system and '科目：數學' in review_system and '本章摘要' in review_system and '重點整理' in review_system and any(m.get('role') == 'user' and '兩邊同除以 2' in m.get('content', '') for m in review_body.get('messages', [])), json.dumps(review_body)[:500])
        check('review Ask AI displays the assistant answer', 'AI 助教回覆' in body(page) and 'x = 4' in body(page) and tid(page, 'ask-ai-error').count() == 0, body(page)[:700])
        ask_reply_text = tid(page, 'ask-ai-sheet').inner_text()
        check('Ask AI response strips Markdown and LaTeX', '先移項' in ask_reply_text and 'x = 4' in ask_reply_text and '1/2' in ask_reply_text and '**' not in ask_reply_text and '\\frac' not in ask_reply_text and '$' not in ask_reply_text, ask_reply_text[:400])
        tid(page, 'ask-ai-input').fill('再給我一個例子')
        tid(page, 'ask-ai-send').click()
        wait(page, 950)
        followup_body = json.loads(ai_requests[-1]['body'])
        check('review Ask AI keeps conversation history for follow-up', [m.get('role') for m in followup_body.get('messages', [])] == ['system', 'user', 'assistant', 'user'] and '再給我一個例子' in followup_body['messages'][-1].get('content', ''), str([m.get('role') for m in followup_body.get('messages', [])]))
        shot(page, 'ai-ask-review.png')
        tid(page, 'ask-ai-clear').click()
        wait(page, 200)
        check('Ask AI clear conversation resets messages', tid(page, 'ask-ai-empty').count() == 1 and 'AI 助教回覆' not in tid(page, 'ask-ai-sheet').inner_text())
        tid(page, 'ask-ai-close').click()
        wait(page, 300)

        tid(page, 'start-chapter-quiz').click()
        wait(page, 900)
        check('quiz run shows Ask AI entry points', url(page) == '/quiz/run' and tid(page, 'quiz-open-ai').count() == 1 and tid(page, 'quiz-ask-ai').count() == 1)
        tid(page, 'quiz-open-ai').click()
        wait(page, 500)
        quiz_sheet_text = tid(page, 'ask-ai-sheet').inner_text()
        check('quiz Ask AI sheet opens with quiz context hint', tid(page, 'ask-ai-sheet').count() == 1 and '測驗中' in quiz_sheet_text and '已附上目前題目與選項' in quiz_sheet_text and 'DeepSeek・deepseek-reasoner' in quiz_sheet_text, quiz_sheet_text[:400])
        tid(page, 'ask-ai-suggestion-0').click()
        wait(page, 150)
        tid(page, 'ask-ai-input').fill('這題在考什麼觀念？')
        before_ask = len(ai_requests)
        tid(page, 'ask-ai-send').click()
        wait(page, 950)
        quiz_body = json.loads(ai_requests[-1]['body']) if len(ai_requests) > before_ask else {}
        quiz_system = quiz_body.get('messages', [{}])[0].get('content', '') if quiz_body else ''
        check('quiz Ask AI sends current question and options without revealing answer', len(ai_requests) == before_ask + 1 and '模式：測驗中' in quiz_system and '目前題目' in quiz_system and '選項：' in quiz_system and '尚未公布答案與解析' in quiz_system and '官方解析' not in quiz_system and any(m.get('role') == 'user' and '這題在考什麼觀念' in m.get('content', '') for m in quiz_body.get('messages', [])), quiz_system[:600])
        check('quiz Ask AI displays answer inside quiz without leaving screen', 'AI 助教回覆' in body(page) and 'x = 4' in body(page) and url(page) == '/quiz/run' and tid(page, 'ask-ai-error').count() == 0, body(page)[:700])
        shot(page, 'ai-ask-quiz.png')
        tid(page, 'ask-ai-close').click()
        wait(page, 300)

        section('Custom subjects and chapters')
        page.goto(BASE + 'subjects', wait_until='networkidle')
        wait(page, 800)
        check('subjects page shows custom curriculum entry', tid(page, 'subjects-custom-curriculum').count() == 1 and '新增自訂科目與章節' in body(page), body(page)[:500])
        tid(page, 'subjects-custom-curriculum').click()
        wait(page, 600)
        check('custom curriculum manager opens empty', url(page) == '/custom-curriculum' and tid(page, 'custom-add-subject').count() == 1 and tid(page, 'custom-subject-empty').count() == 1 and tid(page, 'custom-chapter-empty').count() == 1, body(page)[:500])
        tid(page, 'custom-add-subject').click()
        wait(page, 350)
        tid(page, 'custom-subject-save').click()
        wait(page, 250)
        check('custom subject validates empty name', tid(page, 'custom-subject-error').count() == 1 and '請輸入科目名稱' in tid(page, 'custom-subject-error').inner_text(), body(page)[:400])
        tid(page, 'custom-subject-name').fill('程式設計')
        tid(page, 'custom-subject-tagline').fill('用自己的步調學程式')
        tid(page, 'custom-subject-description').fill('Python 入門與邏輯練習')
        tid(page, 'custom-subject-color-2').click()
        tid(page, 'custom-subject-save').click()
        wait(page, 500)
        st_custom = state(page)
        custom_subj = st_custom['customSubjects'][0]
        check('custom subject saved locally and shown', custom_subj['name'] == '程式設計' and custom_subj['id'].startswith('custom-subj-') and custom_subj['color'] == '#A4582E' and tid(page, f"custom-subject-row-{custom_subj['id']}").count() == 1 and '已新增科目' in body(page), str(custom_subj)[:300])
        tid(page, f"custom-subject-add-chapter-{custom_subj['id']}").click()
        wait(page, 350)
        check('chapter editor opens from custom subject', tid(page, 'custom-chapter-sheet').count() == 1 and '新增章節' in body(page), body(page)[:400])
        tid(page, 'custom-chapter-title').fill('變數與資料型別')
        tid(page, 'custom-chapter-subtitle').fill('Python 入門')
        tid(page, 'custom-chapter-content').fill('變數是用來儲存資料的名稱。\n\nPython 常見型別：int、float、str、bool。')
        tid(page, 'custom-chapter-save').click()
        wait(page, 500)
        st_custom = state(page)
        custom_ch = st_custom['customChapters'][0]
        check('custom chapter saved under custom subject without volume', custom_ch['title'] == '變數與資料型別' and custom_ch['subjectId'] == custom_subj['id'] and custom_ch.get('vol') in (None, '') and custom_ch['content'].startswith('變數是') and tid(page, f"custom-chapter-row-{custom_ch['id']}").count() == 1, str(custom_ch)[:300])

        page.goto(BASE + 'subject/math', wait_until='networkidle')
        wait(page, 700)
        tid(page, 'subject-add-chapter').click()
        wait(page, 450)
        check('subject page opens add chapter prefilled for subject', tid(page, 'custom-chapter-sheet').count() == 1 and tid(page, 'custom-chapter-title').count() == 1)
        tid(page, 'custom-chapter-title').fill('我的三角公式筆記')
        tid(page, 'custom-chapter-vol-8-1').click()
        tid(page, 'custom-chapter-content').fill('直角三角形：a² + b² = c²。')
        tid(page, 'custom-chapter-save').click()
        wait(page, 500)
        st_custom = state(page)
        math_ch = [c for c in st_custom['customChapters'] if c['title'] == '我的三角公式筆記'][0]
        check('custom chapter can be added to built-in subject', math_ch['subjectId'] == 'math' and math_ch['vol'] == '8-1' and '我的三角公式筆記' in body(page), str(math_ch)[:300])

        page.goto(BASE + 'subjects', wait_until='networkidle')
        wait(page, 700)
        check('custom subject and chapters appear in subjects overview', '共 10 科・224 章' in body(page) and tid(page, 'filter-custom').count() == 1 and '程式設計' in body(page), body(page)[:600])
        tid(page, 'filter-custom').click()
        wait(page, 250)
        check('custom filter shows only custom subject', '程式設計' in body(page) and '國語文' not in body(page), body(page)[:500])
        shot(page, 'custom-subjects-list.png')

        page.goto(BASE + 'subject/' + custom_subj['id'], wait_until='networkidle')
        wait(page, 700)
        check('custom subject page shows its chapters', '程式設計' in body(page) and '變數與資料型別' in body(page) and tid(page, 'subject-add-chapter').count() == 1, body(page)[:600])
        shot(page, 'custom-subject-page.png')

        page.goto(BASE + 'mybank', wait_until='networkidle')
        wait(page, 800)
        tid(page, 'bank-open-ai').click()
        wait(page, 400)
        tid(page, f"ai-subject-{custom_subj['id']}").click()
        wait(page, 300)
        tid(page, 'ai-chapters-toggle').click()
        wait(page, 250)
        check('AI question chapter picker includes custom chapters', tid(page, f"ai-chapter-{custom_ch['id']}").count() == 1 and '自訂章節' in tid(page, 'ai-chapters-panel').inner_text() and '變數與資料型別' in tid(page, 'ai-chapters-panel').inner_text(), tid(page, 'ai-chapters-panel').inner_text()[:300])
        tid(page, f"ai-chapter-{custom_ch['id']}").click()
        wait(page, 200)
        check('AI chapter picker selects custom chapter', '已選 1 章：變數與資料型別' in tid(page, 'ai-chapters-toggle').inner_text(), tid(page, 'ai-chapters-toggle').inner_text())
        shot(page, 'bank-ai-custom-chapter.png')
        tid(page, 'ai-close').click()
        wait(page, 300)

        page.goto(BASE + 'chapter/' + custom_ch['id'], wait_until='networkidle')
        wait(page, 800)
        t_c = body(page)
        check('custom chapter page shows notes and marks visited', '變數是用來儲存資料的名稱。' in t_c and 'Python 常見型別' in t_c and tid(page, 'custom-chapter-content').count() == 1 and custom_ch['id'] in state(page)['studied'] and state(page)['lastChapter'] == custom_ch['id'], t_c[:600])
        shot(page, 'custom-chapter-page.png')
        page.reload(wait_until='networkidle')
        wait(page, 900)
        check('custom chapter persists after reload', '變數是用來儲存資料的名稱。' in body(page) and '程式設計' in body(page), body(page)[:500])

        page.goto(BASE + 'volume/7-1', wait_until='networkidle')
        wait(page, 700)
        check('unassigned custom chapter is omitted from volume tabs', '變數與資料型別' not in body(page), body(page)[:500])
        page.goto(BASE + 'volume/8-1', wait_until='networkidle')
        wait(page, 700)
        check('custom chapter with chosen volume appears in volume review list', '我的三角公式筆記' in body(page), body(page)[:600])
        page.goto(BASE + 'search', wait_until='networkidle')
        wait(page, 700)
        tid(page, 'search-input').fill('變數與資料型別')
        wait(page, 400)
        check('search finds custom chapter', page.locator('[data-testid^="search-result-"]').count() >= 1 and '變數與資料型別' in body(page), body(page)[:500])

        page.goto(BASE + 'custom-curriculum', wait_until='networkidle')
        wait(page, 700)
        tid(page, f"custom-subject-edit-{custom_subj['id']}").click()
        wait(page, 350)
        tid(page, 'custom-subject-name').fill('程式設計入門')
        tid(page, 'custom-subject-save').click()
        wait(page, 500)
        check('editing custom subject updates live subject', any(x['name'] == '程式設計入門' for x in state(page)['customSubjects']) and '程式設計入門' in body(page), body(page)[:500])
        tid(page, f"custom-chapter-delete-{custom_ch['id']}").click()
        wait(page, 300)
        check('delete confirmation modal opens', tid(page, 'custom-delete-confirm').count() == 1 and '刪除自訂章節' in tid(page, 'custom-delete-confirm').inner_text())
        tid(page, 'custom-delete-cancel').click()
        wait(page, 250)
        check('cancel keeps custom chapter', tid(page, f"custom-chapter-row-{custom_ch['id']}").count() == 1)
        tid(page, f"custom-chapter-delete-{custom_ch['id']}").click()
        wait(page, 250)
        tid(page, 'custom-delete-ok').click()
        wait(page, 450)
        check('confirm deletes custom chapter and cleans studied', tid(page, f"custom-chapter-row-{custom_ch['id']}").count() == 0 and custom_ch['id'] not in state(page)['studied'])
        tid(page, f"custom-chapter-delete-{math_ch['id']}").click()
        wait(page, 250)
        tid(page, 'custom-delete-ok').click()
        wait(page, 450)
        tid(page, f"custom-subject-delete-{custom_subj['id']}").click()
        wait(page, 250)
        tid(page, 'custom-delete-ok').click()
        wait(page, 500)
        page.goto(BASE + 'subjects', wait_until='networkidle')
        wait(page, 700)
        check('deleting custom content restores curriculum counts', '共 9 科・222 章' in body(page) and tid(page, 'filter-custom').count() == 0, body(page)[:500])

        section('Custom mascot: upload image + multiple tap sounds/reactions')
        page.goto(BASE + 'me', wait_until='networkidle')
        wait(page, 900)
        check('me page includes my mascot menu entry', tid(page, 'menu-mascot').count() == 1 and '我的吉祥物' in tid(page, 'menu-mascot').inner_text(), tid(page, 'menu-mascot').inner_text() if tid(page, 'menu-mascot').count() else 'none')
        tid(page, 'menu-mascot').click()
        page.wait_for_selector('[data-testid="mascot-pick-image"]', timeout=10000)
        wait(page, 500)
        check('mascot page starts empty with upload controls', url(page) == '/mascot' and tid(page, 'mascot-main-empty').count() == 1 and tid(page, 'mascot-pick-image').count() == 1 and tid(page, 'mascot-pick-sounds').count() == 1 and tid(page, 'mascot-pick-reactions').count() == 1 and '0/8' in tid(page, 'mascot-sounds-card').inner_text() and '0/8' in tid(page, 'mascot-reactions-card').inner_text(), body(page)[:700])

        mascot_icon = os.path.join(REPO, 'mobile', 'assets', 'icon.png')
        mascot_splash = os.path.join(REPO, 'mobile', 'assets', 'splash-icon.png')
        sound_dir = os.path.join(REPO, 'mobile', 'assets', 'sounds')
        with page.expect_file_chooser(timeout=10000) as fc_info:
            tid(page, 'mascot-pick-image').click()
        fc_info.value.set_files(mascot_icon)
        page.wait_for_selector('[data-testid="mascot-main-image"] img', timeout=15000)
        wait(page, 700)
        check('uploading a mascot image shows it in the tap stage', img_loaded(page, 'mascot-main-image') and '已上傳' in body(page) and 'icon.png' in tid(page, 'mascot-image-meta').inner_text(), body(page)[:600])

        with page.expect_file_chooser(timeout=10000) as fc_info:
            tid(page, 'mascot-pick-sounds').click()
        fc_info.value.set_files([
            os.path.join(sound_dir, 'correct.wav'),
            os.path.join(sound_dir, 'wrong.wav'),
            os.path.join(sound_dir, 'tap.wav'),
        ])
        page.wait_for_selector('[data-testid="mascot-sound-list"] [data-testid^="mascot-sound-row-"]', timeout=15000)
        wait(page, 900)
        t_mascot = body(page)
        check('multiple audio files upload together in one selection', page.locator('[data-testid^="mascot-sound-row-"]:visible').count() == 3 and '3/8' in tid(page, 'mascot-sounds-card').inner_text() and 'correct.wav' in t_mascot and 'wrong.wav' in t_mascot and 'tap.wav' in t_mascot, t_mascot[:900])

        with page.expect_file_chooser(timeout=10000) as fc_info:
            tid(page, 'mascot-pick-reactions').click()
        fc_info.value.set_files([mascot_icon, mascot_splash])
        page.wait_for_selector('[data-testid="mascot-reaction-list"] [data-testid^="mascot-reaction-row-"]', timeout=15000)
        wait(page, 900)
        t_mascot = body(page)
        check('multiple click images upload together', page.locator('[data-testid^="mascot-reaction-row-"]:visible').count() == 2 and '2/8' in tid(page, 'mascot-reactions-card').inner_text() and 'icon.png' in t_mascot and 'splash-icon.png' in t_mascot, t_mascot[:900])

        page.evaluate("""() => {
            window.__mascotPlayCount = 0;
            const orig = HTMLMediaElement.prototype.play;
            HTMLMediaElement.prototype.play = function () {
                window.__mascotPlayCount += 1;
                try {
                    const p = orig.apply(this, arguments);
                    if (p && typeof p.catch === 'function') p.catch(() => {});
                    return p;
                } catch (e) {
                    return Promise.resolve();
                }
            };
        }""")
        tid(page, 'mascot-tap').click()
        wait(page, 600)
        status1 = tid(page, 'mascot-tap-status').inner_text()
        check('tapping mascot plays first sound and shows first reaction image', 'correct.wav' in status1 and 'icon.png' in status1 and img_loaded(page, 'mascot-reaction-image') and page.evaluate("() => window.__mascotPlayCount || 0") >= 1 and '已點 1 次' in body(page), status1)
        shot(page, 'mascot-filled.png')
        tid(page, 'mascot-tap').click()
        wait(page, 600)
        status2 = tid(page, 'mascot-tap-status').inner_text()
        check('second tap cycles to the next sound and click image', 'wrong.wav' in status2 and 'splash-icon.png' in status2 and img_loaded(page, 'mascot-reaction-image') and '已點 2 次' in body(page), status2)
        tid(page, 'mascot-tap').click()
        wait(page, 500)
        status3 = tid(page, 'mascot-tap-status').inner_text()
        check('tap sequence wraps through multiple uploaded sounds', 'tap.wav' in status3 and 'icon.png' in status3 and '已點 3 次' in body(page), status3)

        mascot_meta = json.loads(page.evaluate("() => localStorage.getItem('capreview.mascot.v1') || '{}'"))
        sounds_meta = mascot_meta.get('sounds', [])
        reactions_meta = mascot_meta.get('reactions', [])
        first_sound = sounds_meta[0] if sounds_meta else None
        meta_assets = ([mascot_meta.get('image')] if mascot_meta.get('image') else []) + sounds_meta + reactions_meta
        check('mascot metadata stores image, three sounds and two reactions locally', bool(mascot_meta.get('image')) and len(sounds_meta) == 3 and len(reactions_meta) == 2 and all('uri' not in a for a in meta_assets) and mascot_meta.get('image', {}).get('transparent') is True, str(mascot_meta)[:500])
        tid(page, f"mascot-sound-remove-{first_sound['id']}").click()
        wait(page, 700)
        mascot_after_remove = json.loads(page.evaluate("() => localStorage.getItem('capreview.mascot.v1') || '{}'"))
        check('removing one sound updates list and metadata', page.locator('[data-testid^="mascot-sound-row-"]:visible').count() == 2 and len(mascot_after_remove.get('sounds', [])) == 2 and 'correct.wav' not in tid(page, 'mascot-sounds-card').inner_text(), tid(page, 'mascot-sounds-card').inner_text()[:400])

        page.reload(wait_until='networkidle')
        page.wait_for_selector('[data-testid="mascot-main-image"] img', timeout=15000)
        wait(page, 900)
        check('mascot image, sounds and click images persist after reload', img_loaded(page, 'mascot-main-image') and page.locator('[data-testid^="mascot-sound-row-"]:visible').count() == 2 and page.locator('[data-testid^="mascot-reaction-row-"]:visible').count() == 2 and 'wrong.wav' in tid(page, 'mascot-sounds-card').inner_text(), body(page)[:700])
        tid(page, 'mascot-tap').click()
        wait(page, 600)
        status_reload = tid(page, 'mascot-tap-status').inner_text()
        check('tap still plays a remaining sound and reaction image after reload', 'wrong.wav' in status_reload and 'icon.png' in status_reload and img_loaded(page, 'mascot-reaction-image'), status_reload)

        # Floating mascot across pages: draggable, tap-triggered, off switch in settings.
        check('mascot settings show floating overlay controls and hide it on settings page', tid(page, 'mascot-overlay-card').count() == 1 and '已開啟' in tid(page, 'mascot-overlay-status').inner_text() and page.locator('[data-testid="floating-mascot"]:visible').count() == 0, body(page)[:700])
        tid(page, 'tab-home').click()
        page.wait_for_selector('[data-testid="floating-mascot"]', timeout=10000)
        wait(page, 900)
        floating_bg = page.evaluate("() => { const el = document.querySelector('[data-testid=\"floating-mascot\"]'); return el ? getComputedStyle(el).backgroundColor : ''; }")
        check('transparent floating mascot shows its contour directly without close button', url(page) == '/home' and page.locator('[data-testid="floating-mascot"]:visible').count() == 1 and img_loaded(page, 'floating-mascot-image') and floating_bg in ('rgba(0, 0, 0, 0)', 'transparent') and page.locator('[data-testid="floating-mascot-close"]:visible').count() == 0, f'bg={floating_bg} ' + body(page)[:400])
        page.evaluate("""() => {
            window.__mascotPlayCount = 0;
            const orig = HTMLMediaElement.prototype.play;
            HTMLMediaElement.prototype.play = function () {
                window.__mascotPlayCount += 1;
                try {
                    const p = orig.apply(this, arguments);
                    if (p && typeof p.catch === 'function') p.catch(() => {});
                    return p;
                } catch (e) {
                    return Promise.resolve();
                }
            };
        }""")
        tid(page, 'floating-mascot').click()
        wait(page, 600)
        check('tapping floating mascot plays a sound and shows reaction bubble', page.evaluate("() => window.__mascotPlayCount || 0") >= 1 and page.locator('[data-testid="floating-mascot-reaction"]:visible').count() == 1 and img_loaded(page, 'floating-mascot-reaction-image'), body(page)[:500])
        reaction_src_1 = page.evaluate("() => { const el = document.querySelector('[data-testid=\"floating-mascot-reaction-image\"] img'); return el ? el.src : ''; }")
        tid(page, 'floating-mascot').click()
        wait(page, 450)
        reaction_src_2 = page.evaluate("() => { const el = document.querySelector('[data-testid=\"floating-mascot-reaction-image\"] img'); return el ? el.src : ''; }")
        check('second floating tap cycles to the next reaction image', bool(reaction_src_1) and bool(reaction_src_2) and reaction_src_1 != reaction_src_2, f'{reaction_src_1} / {reaction_src_2}')

        drag_box = tid(page, 'floating-mascot').bounding_box()
        drag_dx, drag_dy = -150, 120
        target_x = max(30, drag_box['x'] + drag_box['width'] / 2 + drag_dx)
        target_y = min(760, drag_box['y'] + drag_box['height'] / 2 + drag_dy)
        page.mouse.move(drag_box['x'] + drag_box['width'] / 2, drag_box['y'] + drag_box['height'] / 2)
        page.mouse.down()
        page.mouse.move(target_x, target_y, steps=12)
        page.mouse.up()
        wait(page, 600)
        moved_box = tid(page, 'floating-mascot').bounding_box()
        moved_prefs = json.loads(page.evaluate("() => localStorage.getItem('capreview.mascot.overlay.v1') || '{}'"))
        check('floating mascot can be dragged to a new position and position is saved', abs(moved_box['x'] - drag_box['x']) > 30 and abs(moved_box['y'] - drag_box['y']) > 30 and moved_prefs.get('enabled') is True and moved_prefs.get('x', 1) < 0.8, f"from={drag_box} to={moved_box} prefs={moved_prefs}")

        tid(page, 'tab-subjects').click()
        wait(page, 900)
        subjects_box = tid(page, 'floating-mascot').bounding_box()
        check('floating mascot appears on other pages with the saved position', url(page) == '/subjects' and page.locator('[data-testid="floating-mascot"]:visible').count() == 1 and abs(subjects_box['x'] - moved_box['x']) < 8 and abs(subjects_box['y'] - moved_box['y']) < 8, f"home={moved_box} subjects={subjects_box}")
        tid(page, 'tab-me').click()
        wait(page, 900)
        check('floating mascot also appears on My page', url(page) == '/me' and page.locator('[data-testid="floating-mascot"]:visible').count() == 1 and img_loaded(page, 'floating-mascot-image'), body(page)[:500])

        page.goto(BASE + 'mascot', wait_until='networkidle')
        wait(page, 1000)
        check('mascot settings show overlay enabled and stay hidden on settings page', '已開啟' in tid(page, 'mascot-overlay-status').inner_text() and page.locator('[data-testid="floating-mascot"]:visible').count() == 0, tid(page, 'mascot-overlay-status').inner_text())
        tid(page, 'mascot-overlay-toggle').click()
        wait(page, 500)
        prefs_off = json.loads(page.evaluate("() => localStorage.getItem('capreview.mascot.overlay.v1') || '{}'"))
        check('settings toggle turns off floating mascot and persists disabled setting', '已關閉' in tid(page, 'mascot-overlay-status').inner_text() and prefs_off.get('enabled') is False and page.locator('[data-testid="floating-mascot"]:visible').count() == 0, str(prefs_off))
        tid(page, 'tab-home').click()
        wait(page, 800)
        check('disabled floating mascot stays hidden after navigating', url(page) == '/home' and page.locator('[data-testid="floating-mascot"]:visible').count() == 0)

        page.goto(BASE + 'mascot', wait_until='networkidle')
        wait(page, 1000)
        check('mascot page reflects disabled floating setting', '已關閉' in tid(page, 'mascot-overlay-status').inner_text() and page.locator('[data-testid="floating-mascot"]:visible').count() == 0, tid(page, 'mascot-overlay-status').inner_text())
        tid(page, 'mascot-overlay-toggle').click()
        wait(page, 500)
        prefs_on = json.loads(page.evaluate("() => localStorage.getItem('capreview.mascot.overlay.v1') || '{}'"))
        check('overlay toggle re-enables floating mascot setting', '已開啟' in tid(page, 'mascot-overlay-status').inner_text() and prefs_on.get('enabled') is True, str(prefs_on))
        tid(page, 'mascot-overlay-reset').click()
        wait(page, 500)
        prefs_reset = json.loads(page.evaluate("() => localStorage.getItem('capreview.mascot.overlay.v1') || '{}'"))
        check('reset floating position restores default coordinates', abs(prefs_reset.get('x', 0) - 0.82) < 0.01 and abs(prefs_reset.get('y', 0) - 0.64) < 0.01 and prefs_reset.get('enabled') is True and prefs_reset.get('scale') == 1, str(prefs_reset))
        check('mascot settings show default size 100 percent with size controls', '100%' in tid(page, 'mascot-overlay-size-value').inner_text() and tid(page, 'mascot-overlay-shrink').count() == 1 and tid(page, 'mascot-overlay-enlarge').count() == 1 and tid(page, 'mascot-overlay-size-large').count() == 1, tid(page, 'mascot-overlay-size-value').inner_text())
        tid(page, 'mascot-overlay-enlarge').click()
        wait(page, 350)
        prefs_110 = json.loads(page.evaluate("() => localStorage.getItem('capreview.mascot.overlay.v1') || '{}'"))
        check('enlarge button increases mascot size by 10 percent', '110%' in tid(page, 'mascot-overlay-size-value').inner_text() and prefs_110.get('scale') == 1.1, f"{tid(page, 'mascot-overlay-size-value').inner_text()} prefs={prefs_110}")
        tid(page, 'mascot-overlay-shrink').click()
        wait(page, 350)
        check('shrink button decreases mascot size back to 100 percent', '100%' in tid(page, 'mascot-overlay-size-value').inner_text(), tid(page, 'mascot-overlay-size-value').inner_text())
        tid(page, 'mascot-overlay-size-large').click()
        wait(page, 400)
        prefs_large = json.loads(page.evaluate("() => localStorage.getItem('capreview.mascot.overlay.v1') || '{}'"))
        check('size preset sets large 135 percent mascot', '135%' in tid(page, 'mascot-overlay-size-value').inner_text() and prefs_large.get('scale') == 1.35, str(prefs_large))
        tid(page, 'tab-home').click()
        page.wait_for_selector('[data-testid="floating-mascot"]', timeout=10000)
        wait(page, 800)
        large_box = tid(page, 'floating-mascot').bounding_box()
        check('re-enabled floating mascot returns on home with resized dimensions', url(page) == '/home' and page.locator('[data-testid="floating-mascot"]:visible').count() == 1 and img_loaded(page, 'floating-mascot-image') and 80 <= large_box['width'] <= 92 and large_box['width'] > moved_box['width'] + 15, f"initial={moved_box} large={large_box}")
        shot(page, 'mascot-floating.png')
        page.goto(BASE + 'mascot', wait_until='networkidle')
        wait(page, 1000)
        tid(page, 'mascot-overlay-toggle').click()
        wait(page, 500)
        prefs_final_off = json.loads(page.evaluate("() => localStorage.getItem('capreview.mascot.overlay.v1') || '{}'"))
        check('floating mascot can be turned off in settings without affecting the rest of the app', '已關閉' in tid(page, 'mascot-overlay-status').inner_text() and prefs_final_off.get('enabled') is False and page.locator('[data-testid="floating-mascot"]:visible').count() == 0, str(prefs_final_off))
        tid(page, 'tab-home').click()
        wait(page, 800)
        check('floating mascot stays hidden after settings turn-off', url(page) == '/home' and page.locator('[data-testid="floating-mascot"]:visible').count() == 0)

        section('Login-gated sharing, shared plaza + admin dashboard')
        # Signed-out upload attempt: login gate only (no upload form, no API call).
        page.goto(BASE + 'mybank', wait_until='networkidle')
        page.wait_for_timeout(1000)
        tid(page, 'bank-open-share').click()
        wait(page, 450)
        check('signed-out share modal shows login gate instead of upload form', tid(page, 'share-login-gate').count() == 1 and '上傳題目前需要先登入' in tid(page, 'share-login-gate').inner_text() and tid(page, 'share-title').count() == 0 and tid(page, 'share-publish').count() == 0 and tid(page, 'share-login').count() == 1, tid(page, 'share-login-gate').inner_text()[:300] if tid(page, 'share-login-gate').count() else 'no gate')
        check('share login gate explains viewing/importing does not need login', '瀏覽與匯入其他人的題庫不需要登入' in tid(page, 'share-login-gate').inner_text())
        check('no local ownership token is created before login', page.evaluate("() => localStorage.getItem('capreview.shared.v1')") is None)
        shot(page, 'shared-share-modal.png')
        tid(page, 'share-close').click()
        wait(page, 350)

        # Friends: entry from "我的" and signed-out login gate (requires Google login).
        page.goto(BASE + 'me', wait_until='networkidle')
        wait(page, 900)
        check('me menu links to friends', tid(page, 'menu-friends').count() == 1 and '好友與名片' in tid(page, 'menu-friends').inner_text(), tid(page, 'menu-friends').inner_text() if tid(page, 'menu-friends').count() else 'none')
        tid(page, 'menu-friends').click()
        wait(page, 700)
        page.wait_for_selector('[data-testid="friends-login-gate"]', timeout=10000)
        check('friends route shows signed-out login gate', url(page) == '/friends' and tid(page, 'friends-login-gate').count() == 1 and '先登入 Google 帳號' in tid(page, 'friends-login-gate').inner_text() and tid(page, 'friends-login').count() == 1 and tid(page, 'my-friend-card').count() == 0, body(page)[:300])
        check('friends login gate explains card privacy', 'Email 不會顯示在名片上' in tid(page, 'friends-login-gate').inner_text())
        check('signed-out friends gate shows Android-only background notification hint on web', tid(page, 'friends-notify-card').count() == 1 and 'Web 版不支援背景通知' in tid(page, 'friends-notify-card').inner_text() and tid(page, 'friends-notify-toggle').count() == 0, tid(page, 'friends-notify-card').inner_text()[:200] if tid(page, 'friends-notify-card').count() else 'missing')
        shot(page, 'friends-login-gate.png')

        # Mock KV-backed public + admin APIs for the plaza/browse/import and admin dashboard.
        shared_store = {}
        shared_seq = {'t': 2000000001000}
        shared_requests = []
        admin_requests = []
        seed_id = 'dddddddddddddddd'
        seed2_id = 'eeeeeeeeeeeeeeee'

        def shared_refresh(p, seq):
            p['questionCount'] = len(p['questions'])
            p['subjectIds'] = list(dict.fromkeys(q['subjectId'] for q in p['questions']))
            p.setdefault('status', 'active')
            p['updatedAt'] = seq
            return p

        shared_store[seed_id] = shared_refresh({
            'id': seed_id,
            'title': '同學的英文題庫',
            'description': '現在完成式與介系詞練習',
            'author': '小華',
            'questions': [
                {'subjectId': 'english', 'topic': '現在完成式', 'question': 'She ___ her homework already.', 'options': ['finish', 'finishes', 'has finished', 'finished'], 'answer': 2, 'explanation': 'already 搭配現在完成式 has finished。'},
                {'subjectId': 'english', 'topic': '介系詞', 'question': 'I am interested ___ science.', 'options': ['on', 'in', 'at', 'for'], 'answer': 1, 'explanation': 'be interested in 是固定搭配。'},
            ],
            'ownerUid': 'uid-bob',
            'ownerEmail': 'bob@example.com',
            'ownerName': '小華',
            'createdAt': 1999999990000,
        }, 2000000000000)
        shared_store[seed2_id] = shared_refresh({
            'id': seed2_id,
            'title': '數學精選兩題',
            'description': '一元一次方程式基礎練習',
            'author': '小美',
            'questions': [
                {'subjectId': 'math', 'topic': '一元一次方程式', 'question': '解 2x + 3 = 11，x = ?', 'options': ['2', '3', '4', '5'], 'answer': 2, 'explanation': '2x = 8，x = 4。'},
                {'subjectId': 'math', 'topic': '代數', 'question': '若 3x = 12，則 x = ?', 'options': ['2', '3', '4', '6'], 'answer': 2, 'explanation': '兩邊同除以 3，得 x = 4。'},
            ],
            'ownerUid': 'uid-carol',
            'ownerEmail': 'carol@example.com',
            'ownerName': '小美',
            'createdAt': 1999999995000,
        }, 2000000000500)

        def shared_public(p):
            return {k: p[k] for k in ('id', 'title', 'description', 'author', 'questionCount', 'subjectIds', 'createdAt', 'updatedAt')}

        def shared_admin(p):
            return {**shared_public(p), 'ownerUid': p.get('ownerUid', ''), 'ownerEmail': p.get('ownerEmail', ''), 'ownerName': p.get('ownerName', ''), 'status': p.get('status', 'active')}

        def shared_handler(route):
            req = route.request
            method = req.method
            tail = req.url.split('/api/shared-banks', 1)[1].split('?')[0].strip('/')
            shared_requests.append({'method': method, 'tail': tail, 'body': req.post_data or ''})
            if method == 'GET' and not tail:
                active = [p for p in shared_store.values() if p.get('status') != 'hidden']
                active.sort(key=lambda p: -p['updatedAt'])
                banks = [{**shared_public(p), 'mine': False} for p in active]
                route.fulfill(status=200, content_type='application/json', body=json.dumps({'banks': banks, 'total': len(banks)}, ensure_ascii=False))
                return
            if method == 'GET' and tail:
                pack = shared_store.get(tail)
                if not pack or pack.get('status') == 'hidden':
                    route.fulfill(status=404, content_type='application/json', body=json.dumps({'error': '找不到這份共享題庫'}, ensure_ascii=False))
                    return
                route.fulfill(status=200, content_type='application/json', body=json.dumps({'bank': {**shared_public(pack), 'questions': pack['questions']}}, ensure_ascii=False))
                return
            # Signed-out uploads/updates/deletes must be rejected.
            shared_seq['t'] += 1000
            route.fulfill(status=401, content_type='application/json', body=json.dumps({'error': '請先登入 Google 帳號'}, ensure_ascii=False))

        admin_key_expected = 'test-admin-key'
        def admin_stats():
            packs = list(shared_store.values())
            return {
                'total': len(packs),
                'active': sum(1 for p in packs if p.get('status') != 'hidden'),
                'hidden': sum(1 for p in packs if p.get('status') == 'hidden'),
                'totalQuestions': sum(len(p['questions']) for p in packs),
                'owners': len({p.get('ownerUid') for p in packs if p.get('ownerUid')}),
            }

        def admin_handler(route):
            req = route.request
            method = req.method
            tail = req.url.split('/api/admin/shared-banks', 1)[1].split('?')[0].strip('/')
            key = req.headers.get('x-admin-key', '')
            admin_requests.append({'method': method, 'tail': tail, 'key': key, 'body': req.post_data or ''})
            if key != admin_key_expected:
                route.fulfill(status=401, content_type='application/json', body=json.dumps({'error': '管理員金鑰錯誤或未提供'}, ensure_ascii=False))
                return
            if method == 'GET' and not tail:
                packs = sorted(shared_store.values(), key=lambda p: -p['updatedAt'])
                route.fulfill(status=200, content_type='application/json', body=json.dumps({'banks': [shared_admin(p) for p in packs], 'stats': admin_stats()}, ensure_ascii=False))
                return
            if method == 'GET' and tail:
                pack = shared_store.get(tail)
                if not pack:
                    route.fulfill(status=404, content_type='application/json', body=json.dumps({'error': '找不到這份共享題庫'}, ensure_ascii=False))
                    return
                route.fulfill(status=200, content_type='application/json', body=json.dumps({'bank': {**shared_admin(pack), 'questions': pack['questions']}}, ensure_ascii=False))
                return
            if method == 'PATCH' and tail:
                pack = shared_store.get(tail)
                if not pack:
                    route.fulfill(status=404, content_type='application/json', body=json.dumps({'error': '找不到這份共享題庫'}, ensure_ascii=False))
                    return
                body = json.loads(req.post_data or '{}')
                if body.get('status') not in ('active', 'hidden'):
                    route.fulfill(status=400, content_type='application/json', body=json.dumps({'error': '狀態只能是 active 或 hidden'}, ensure_ascii=False))
                    return
                pack['status'] = body['status']
                route.fulfill(status=200, content_type='application/json', body=json.dumps({'bank': {**shared_admin(pack), 'questions': pack['questions']}}, ensure_ascii=False))
                return
            if method == 'DELETE' and tail:
                if tail not in shared_store:
                    route.fulfill(status=404, content_type='application/json', body=json.dumps({'error': '找不到這份共享題庫'}, ensure_ascii=False))
                    return
                del shared_store[tail]
                route.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True}))
                return
            route.fulfill(status=400, content_type='application/json', body=json.dumps({'error': 'bad mock request'}))

        page.route(re.compile(r'.*/api/shared-banks.*'), shared_handler)
        page.route(re.compile(r'.*/api/admin/shared-banks.*'), admin_handler)

        # Public plaza: browse, search, filter, import, dedupe (no login required).
        page.goto(BASE + 'shared', wait_until='networkidle')
        page.wait_for_timeout(1100)
        check('shared plaza loads public packs without login', url(page) == '/shared' and tid(page, f'shared-card-{seed_id}').count() == 1 and tid(page, f'shared-card-{seed2_id}').count() == 1 and '同學的英文題庫' in body(page) and 'by 小華' in body(page) and '數學精選兩題' in body(page) and 'by 小美' in body(page) and '2 題' in body(page), body(page)[:500])
        check('signed-out plaza shows no owned markers or delete buttons', '我分享的' not in body(page) and page.locator('[data-testid^="shared-delete-"]:visible').count() == 0)
        check('shared plaza highlighted under quiz tab', page.evaluate("""() => { const el = document.querySelector('[data-testid="tab-quiz"]'); return !!el && el.innerHTML.includes('rgb(22, 78, 74)'); }"""))
        shot(page, 'shared-plaza.png')
        tid(page, 'shared-search').fill('英文')
        wait(page, 250)
        check('plaza search filters by title/author/description', tid(page, f'shared-card-{seed_id}').count() == 1 and tid(page, f'shared-card-{seed2_id}').count() == 0)
        tid(page, 'shared-search-clear').click()
        wait(page, 200)
        tid(page, 'shared-subject-math').click()
        wait(page, 200)
        check('plaza subject filter shows only matching subject', tid(page, f'shared-card-{seed2_id}').count() == 1 and tid(page, f'shared-card-{seed_id}').count() == 0)
        tid(page, 'shared-search').fill('完全不存在')
        wait(page, 200)
        check('plaza shows empty search state', tid(page, 'shared-empty').count() == 1 and '找不到符合的題庫' in tid(page, 'shared-empty').inner_text())
        tid(page, 'shared-search-clear').click()
        wait(page, 200)
        tid(page, 'shared-subject-all').click()
        wait(page, 200)

        active_before_import = len([q for q in state(page)['customQuestions'] if not q.get('deleted')])
        tid(page, f'shared-import-{seed_id}').click()
        wait(page, 1000)
        st_imp = state(page)
        active_qs = [q for q in st_imp['customQuestions'] if not q.get('deleted')]
        imported_qs = [q for q in active_qs if q.get('source') == 'shared']
        check('import downloads pack and adds shared-source questions then opens my bank', url(page) == '/mybank' and active_before_import == 2 and len(active_qs) == 4 and len(imported_qs) == 2 and all(q['sourceTitle'] == '同學的英文題庫' and q.get('bank') == '同學的英文題庫' and q['subjectId'] == 'english' and q['model'] == '' for q in imported_qs), str(imported_qs)[:500])
        check('my bank shows imported tag, bank classification, updated count and success toast', '共享・同學的英文題庫' in body(page) and '題庫・同學的英文題庫' in body(page) and '已匯入 2 題到我的題庫' in body(page) and '4' in tid(page, 'bank-hero').inner_text() and '開始練習（4 題）' in body(page), body(page)[:500])
        shot(page, 'shared-imported.png')
        page.goto(BASE + 'shared', wait_until='networkidle')
        page.wait_for_timeout(1000)
        tid(page, f'shared-import-{seed_id}').click()
        wait(page, 900)
        st_dup = state(page)
        check('re-importing the same pack adds no duplicates', url(page) == '/shared' and len([q for q in st_dup['customQuestions'] if not q.get('deleted')]) == 4 and '這些題目已經在你的題庫中了' in body(page), body(page)[:300])
        check('shared plaza shows moderation note', '內容可能未經審核' in body(page) and '請勿匯入' in body(page), body(page)[-400:])

        # Admin dashboard: login gate, stats, search/filter, detail, hide/restore, delete.
        page.goto(BASE + 'admin', wait_until='networkidle')
        page.wait_for_timeout(1000)
        check('admin login gate renders without app tabs', tid(page, 'admin-key').count() == 1 and tid(page, 'admin-login').count() == 1 and '請先登入管理員帳號' in body(page) and '管理員名單由伺服器（Cloudflare KV）判定' in body(page) and tid(page, 'tab-home').count() == 0, body(page)[:400])
        shot(page, 'admin-login.png')
        tid(page, 'admin-key').fill('wrong-key')
        tid(page, 'admin-login').click()
        wait(page, 500)
        check('wrong admin key shows error and stays on login', tid(page, 'admin-login-error').count() == 1 and '管理員金鑰錯誤或未提供' in tid(page, 'admin-login-error').inner_text() and tid(page, 'admin-logout').count() == 0, tid(page, 'admin-login-error').inner_text() if tid(page, 'admin-login-error').count() else 'no error')
        # Mocked 401 from the wrong admin key is expected; filter its browser resource log.
        logs = [l for l in logs if not ('Failed to load resource' in l and '401' in l)]
        tid(page, 'admin-key').fill(admin_key_expected)
        tid(page, 'admin-login').click()
        wait(page, 800)
        check('admin login loads dashboard with stats and packs', tid(page, 'admin-logout').count() == 1 and tid(page, 'admin-stats').count() == 1 and '2' in tid(page, 'admin-stat-總分享數').inner_text() and '2' in tid(page, 'admin-stat-公開中').inner_text() and '0' in tid(page, 'admin-stat-已隱藏').inner_text() and '4' in tid(page, 'admin-stat-總題數').inner_text() and '2' in tid(page, 'admin-stat-分享者').inner_text() and tid(page, f'admin-card-{seed_id}').count() == 1 and tid(page, f'admin-card-{seed2_id}').count() == 1, tid(page, 'admin-stats').inner_text() if tid(page, 'admin-stats').count() else body(page)[:400])
        check('admin cards show owner email/uid and status', 'bob@example.com' in tid(page, f'admin-card-{seed_id}').inner_text() and 'uid-bob' in tid(page, f'admin-card-{seed_id}').inner_text() and 'carol@example.com' in tid(page, f'admin-card-{seed2_id}').inner_text() and '公開中' in tid(page, f'admin-card-{seed_id}').inner_text())
        check('admin API requests include X-Admin-Key', len(admin_requests) >= 2 and all(r['key'] == admin_key_expected for r in admin_requests if r['key'] != 'wrong-key'))
        check('admin session key stored only in sessionStorage (not localStorage)', page.evaluate("() => sessionStorage.getItem('capreview.admin.key')") == admin_key_expected and page.evaluate("() => localStorage.getItem('capreview.admin.key')") is None)
        shot(page, 'admin-dashboard.png')
        tid(page, 'admin-search').fill('英文')
        wait(page, 250)
        check('admin search filters by title/author/email', tid(page, f'admin-card-{seed_id}').count() == 1 and tid(page, f'admin-card-{seed2_id}').count() == 0)
        tid(page, 'admin-search').fill('carol@example.com')
        wait(page, 250)
        check('admin search matches account email', tid(page, f'admin-card-{seed2_id}').count() == 1 and tid(page, f'admin-card-{seed_id}').count() == 0)
        tid(page, 'admin-search').fill('')
        wait(page, 250)

        tid(page, f'admin-view-{seed_id}').click()
        wait(page, 700)
        detail_text = tid(page, 'admin-question-0').inner_text() if tid(page, 'admin-question-0').count() else ''
        check('admin detail sheet shows full questions and owner info', 'She ___ her homework already.' in detail_text and 'C. has finished' in detail_text and 'already 搭配現在完成式' in detail_text and tid(page, 'admin-detail-close').count() == 1, detail_text[:300])
        shot(page, 'admin-detail.png')
        tid(page, 'admin-detail-close').click()
        wait(page, 350)

        tid(page, f'admin-toggle-{seed_id}').click()
        wait(page, 700)
        check('admin hide updates card, tag and stats', '已隱藏' in tid(page, f'admin-card-{seed_id}').inner_text() and '1' in tid(page, 'admin-stat-公開中').inner_text() and '1' in tid(page, 'admin-stat-已隱藏').inner_text() and shared_store[seed_id]['status'] == 'hidden' and '已隱藏題庫' in body(page), body(page)[:300])
        # Public plaza no longer lists the hidden pack.
        page.goto(BASE + 'shared', wait_until='networkidle')
        page.wait_for_timeout(1000)
        check('hidden pack disappears from public plaza', tid(page, f'shared-card-{seed_id}').count() == 0 and tid(page, f'shared-card-{seed2_id}').count() == 1 and tid(page, 'shared-search').count() == 1)
        # Return to admin: sessionStorage restores the session automatically.
        page.goto(BASE + 'admin', wait_until='networkidle')
        page.wait_for_timeout(1000)
        check('admin session restores from sessionStorage after reload', tid(page, 'admin-logout').count() == 1 and tid(page, f'admin-card-{seed_id}').count() == 1)
        tid(page, 'admin-filter-hidden').click()
        wait(page, 250)
        check('hidden filter shows only hidden packs', tid(page, f'admin-card-{seed_id}').count() == 1 and tid(page, f'admin-card-{seed2_id}').count() == 0)
        tid(page, f'admin-toggle-{seed_id}').click()
        wait(page, 700)
        check('admin restore makes pack active again', shared_store[seed_id]['status'] == 'active' and '0' in tid(page, 'admin-stat-已隱藏').inner_text() and '2' in tid(page, 'admin-stat-公開中').inner_text() and '已恢復公開' in body(page))
        tid(page, 'admin-filter-all').click()
        wait(page, 250)

        # Delete confirmation: cancel then confirm permanently removes pack.
        tid(page, f'admin-delete-{seed2_id}').click()
        wait(page, 350)
        check('admin delete confirmation appears with pack title', '永久刪除這份共享題庫？' in body(page) and '數學精選兩題' in body(page) and '無法復原' in body(page))
        tid(page, 'admin-delete-cancel').click()
        wait(page, 300)
        check('admin delete cancel keeps pack', seed2_id in shared_store and tid(page, f'admin-card-{seed2_id}').count() == 1)
        tid(page, f'admin-delete-{seed2_id}').click()
        wait(page, 300)
        tid(page, 'admin-delete-confirm').click()
        wait(page, 800)
        check('admin delete confirm removes pack and updates stats', seed2_id not in shared_store and tid(page, f'admin-card-{seed2_id}').count() == 0 and '1' in tid(page, 'admin-stat-總分享數').inner_text() and '已刪除共享題庫' in body(page), tid(page, 'admin-stats').inner_text() if tid(page, 'admin-stats').count() else body(page)[:300])
        tid(page, 'admin-logout').click()
        wait(page, 400)
        check('admin logout returns to login gate and clears session', tid(page, 'admin-login').count() == 1 and tid(page, 'admin-logout').count() == 0 and page.evaluate("() => sessionStorage.getItem('capreview.admin.key')") is None)

        run_friends_signed_in(browser)

        run_admin_signed_in(browser)

        section('Not found + desktop frame')
        page.goto(BASE + 'chapter/nope', wait_until='networkidle')
        page.wait_for_timeout(1200)
        t = body(page)
        check('not-found page', '找不到這個章節' in t and '回到首頁' in t, t[:200])
        page.get_by_role('button', name='回到首頁').click()
        wait(page, 500)
        check('not-found CTA -> /home', url(page) == '/home', url(page))

        # desktop framing
        dctx = browser.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1)
        dpage = dctx.new_page()
        dpage.goto(BASE, wait_until='networkidle')
        dpage.wait_for_timeout(1500)
        info = dpage.evaluate("""() => {
            const all = Array.from(document.querySelectorAll('div'));
            const frame = all.find(e => e.getBoundingClientRect().width === 480 && e.getBoundingClientRect().height > 500 && getComputedStyle(e).backgroundColor === 'rgb(247, 244, 238)');
            const r = frame ? frame.getBoundingClientRect() : null;
            const outer = frame ? frame.parentElement : null;
            const or_ = outer ? outer.getBoundingClientRect() : null;
            return {
                outerBg: outer ? getComputedStyle(outer).backgroundColor : null,
                outerBox: or_ ? { x: or_.x, w: or_.width, h: or_.height } : null,
                frame: r ? { x: r.x, w: r.width, h: r.height, bg: getComputedStyle(frame).backgroundColor, shadow: getComputedStyle(frame).boxShadow } : null,
            };
        }""")
        print('  desktop info:', info)
        check('desktop outer bg #E7E1D4 fills viewport', info['outerBg'] == 'rgb(231, 225, 212)' and info['outerBox'] == {'x': 0, 'w': 1440, 'h': 900}, str(info))
        check('desktop frame 480 centred', info['frame'] is not None and abs(info['frame']['x'] - 480) < 1 and info['frame']['w'] == 480, str(info['frame']))
        check('desktop frame bg #F7F4EE + shadow', info['frame'] and info['frame']['bg'] == 'rgb(247, 244, 238)' and 'rgba(22, 78, 74, 0.13)' in info['frame']['shadow'], str(info['frame']))
        dpage.screenshot(path=os.path.join(OUT, 'desktop-home.png'))
        dctx.close()

        section('Console output')
        print('  logs:', len(logs))
        for l in logs[:20]:
            print('   ', l[:300])

        ctx.close()
        browser.close()


def load_env_file(path):
    env = {}
    if not os.path.exists(path):
        return env
    for line in open(path, encoding='utf-8'):
        line = line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue
        key, value = line.split('=', 1)
        env[key.strip()] = value.strip().strip('"').strip("'")
    return env


def run_friends_signed_in(browser):
    """Signed-in friends UI checks.

    Real Google login cannot be automated here, so this dedicated context seeds
    Firebase Auth's persisted IndexedDB user (is used by firebase/auth itself)
    and intercepts /api/friends* with a stateful in-memory mock. The API and
    handler logic are separately covered by friends.test.ts and live 401 checks.
    Expected test artifacts silenced: Firestore sync uses the fake token and
    returns 400 (filtered), and one intentional 404 for an unknown friend code.
    """
    section('Friends + custom name card + study nudges (signed-in UI)')
    env = load_env_file(os.path.join(REPO, 'mobile', '.env'))
    api_key = env.get('EXPO_PUBLIC_FIREBASE_API_KEY', '')
    if not api_key:
        print('  (skipped: mobile/.env missing EXPO_PUBLIC_FIREBASE_API_KEY)')
        return

    alice_id = 'uid-e2e-alice'
    cards = {
        alice_id: {'uid': alice_id, 'code': 'ALIC-E234', 'displayName': '小艾', 'motto': '每天讀 30 分鐘', 'emoji': '🚀', 'theme': 'plum', 'createdAt': 1790000000000, 'updatedAt': 1790000000000},
        'uid-e2e-bob': {'uid': 'uid-e2e-bob', 'code': 'BOBB-2345', 'displayName': '阿博', 'motto': '一起衝會考', 'emoji': '🔥', 'theme': 'sunset', 'createdAt': 1790000000000, 'updatedAt': 1790000000000},
        'uid-e2e-carol': {'uid': 'uid-e2e-carol', 'code': 'CARO-L234', 'displayName': '小美', 'motto': '想和你一起讀書', 'emoji': '🌱', 'theme': 'sky', 'createdAt': 1790000000000, 'updatedAt': 1790000000000},
        'uid-e2e-dave': {'uid': 'uid-e2e-dave', 'code': 'DAVE-6789', 'displayName': '大衛', 'motto': '等待你確認', 'emoji': '🎯', 'theme': 'gold', 'createdAt': 1790000000000, 'updatedAt': 1790000000000},
        'uid-e2e-eve': {'uid': 'uid-e2e-eve', 'code': 'EVEE-3456', 'displayName': '小依', 'motto': '一起讀書吧', 'emoji': '✨', 'theme': 'teal', 'createdAt': 1790000000000, 'updatedAt': 1790000000000},
        'uid-e2e-frank': {'uid': 'uid-e2e-frank', 'code': 'FRAN-4567', 'displayName': '小法', 'motto': '我先邀請你', 'emoji': '🐼', 'theme': 'plum', 'createdAt': 1790000000000, 'updatedAt': 1790000000000},
    }
    friend_ids = ['uid-e2e-bob']
    incoming = {'uid-e2e-carol': 1790000100000}
    outgoing = {'uid-e2e-dave': 1790000150000}
    nudges = [
        {'id': '1790000200000-aaaaaaaa', 'fromUid': 'uid-e2e-bob', 'fromName': '阿博', 'fromEmoji': '🔥', 'fromTheme': 'sunset', 'message': '一起去讀書吧！', 'createdAt': 1790000200000, 'read': False},
        {'id': '1790000100000-bbbbbbbb', 'fromUid': 'uid-e2e-bob', 'fromName': '阿博', 'fromEmoji': '🔥', 'fromTheme': 'sunset', 'message': '今天讀 30 分鐘好嗎？', 'createdAt': 1790000100000, 'read': False},
        {'id': '1790000000000-cccccccc', 'fromUid': 'uid-e2e-bob', 'fromName': '阿博', 'fromEmoji': '🔥', 'fromTheme': 'sunset', 'message': '加油！', 'createdAt': 1790000000000, 'read': True},
    ]
    f_calls = []
    sent_nudges = []

    def overview():
        ordered = sorted(nudges, key=lambda n: (-n['createdAt'], n['id']))
        return {
            'card': cards[alice_id],
            'friends': sorted([cards[i] for i in friend_ids], key=lambda c: c['displayName']),
            'incoming': [{'card': cards[uid], 'requestedAt': ts} for uid, ts in sorted(incoming.items(), key=lambda kv: -kv[1])],
            'outgoing': [{'card': cards[uid], 'requestedAt': ts} for uid, ts in sorted(outgoing.items(), key=lambda kv: -kv[1])],
            'nudges': ordered,
            'unread': sum(1 for n in ordered if not n['read']),
        }

    def friends_handler(route):
        req = route.request
        method = req.method
        tail = req.url.split('/api/friends', 1)[1].split('?')[0].rstrip('/')
        payload = {}
        if req.post_data:
            try:
                payload = json.loads(req.post_data)
            except Exception:
                payload = {}
        f_calls.append({'method': method, 'tail': tail, 'body': payload, 'auth': req.headers.get('authorization', '')})

        def ok(status=200, data=None):
            route.fulfill(status=status, content_type='application/json', body=json.dumps(data if data is not None else {}))

        if req.headers.get('authorization', '') != 'Bearer fake-access':
            return ok(401, {'error': '請先登入 Google 帳號'})
        if method == 'GET' and not tail:
            return ok(200, overview())
        if method == 'PUT' and tail == '/card':
            c = cards[alice_id]
            for key in ('displayName', 'motto', 'emoji', 'theme'):
                if key in payload:
                    c[key] = payload[key]
            c['updatedAt'] += 1
            return ok(200, {'card': c})
        if method == 'POST' and tail == '/requests':
            code = str(payload.get('code', '')).replace('-', '')
            if code == 'FRAN4567':
                if 'uid-e2e-frank' not in friend_ids:
                    friend_ids.append('uid-e2e-frank')
                return ok(200, {'status': 'accepted', 'card': cards['uid-e2e-frank']})
            target = next((c for c in cards.values() if c['code'].replace('-', '') == code), None)
            if not target:
                return ok(404, {'error': '找不到這個好友代碼'})
            if target['uid'] == alice_id:
                return ok(400, {'error': '不能加自己為好友'})
            if target['uid'] in friend_ids:
                return ok(409, {'error': '你們已經是好友了'})
            if target['uid'] in outgoing:
                return ok(409, {'error': '已送出好友邀請，等待對方確認'})
            outgoing[target['uid']] = 1790000300000
            return ok(201, {'status': 'pending', 'card': target})
        if method == 'POST' and tail == '/requests/accept':
            uid = payload.get('uid', '')
            if uid in incoming:
                del incoming[uid]
                if uid not in friend_ids:
                    friend_ids.append(uid)
                return ok(200, {'ok': True, 'card': cards[uid]})
            return ok(404, {'error': '這則好友邀請已不存在或已取消'})
        if method == 'POST' and tail == '/requests/decline':
            uid = payload.get('uid', '')
            if uid in incoming:
                del incoming[uid]
                return ok(200, {'ok': True, 'direction': 'incoming'})
            if uid in outgoing:
                del outgoing[uid]
                return ok(200, {'ok': True, 'direction': 'outgoing'})
            return ok(404, {'error': '找不到這則好友邀請'})
        if method == 'DELETE' and tail.startswith('/'):
            uid = tail.lstrip('/')
            if uid in friend_ids:
                friend_ids.remove(uid)
                return ok(200, {'ok': True})
            return ok(404, {'error': '找不到這位好友'})
        if method == 'POST' and tail == '/nudges':
            to_uid = payload.get('toUid', '')
            if to_uid not in friend_ids:
                return ok(403, {'error': '只能提醒好友讀書'})
            message = str(payload.get('message', '')).strip()
            if not message:
                return ok(400, {'error': '請輸入提醒內容'})
            me = cards[alice_id]
            nudge = {
                'id': '1790000900000-%08x' % (len(f_calls) + 1),
                'fromUid': alice_id,
                'fromName': me['displayName'],
                'fromEmoji': me['emoji'],
                'fromTheme': me['theme'],
                'message': message,
                'createdAt': 1790000900000 + len(f_calls),
                'read': False,
            }
            sent_nudges.append({'toUid': to_uid, 'nudge': nudge})
            return ok(201, {'ok': True, 'nudge': nudge, 'to': cards[to_uid]})
        if method == 'POST' and tail == '/nudges/read':
            nid = payload.get('id')
            count = 0
            for n in nudges:
                if (nid and n['id'] == nid) or (not nid and not n['read']):
                    if not n['read']:
                        count += 1
                    n['read'] = True
            return ok(200, {'ok': True, 'updated': count})
        return ok(404, {'error': '找不到好友服務端點'})

    fctx = browser.new_context(viewport={'width': 480, 'height': 940}, device_scale_factor=2, is_mobile=True, has_touch=True)
    fctx.grant_permissions(['clipboard-read', 'clipboard-write'])
    fctx.route(re.compile(r'.*/api/friends.*'), friends_handler)
    fpage = fctx.new_page()
    flogs = []
    fpage.on('console', lambda m: flogs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
    fpage.on('pageerror', lambda e: flogs.append(f'[pageerror] {e}'))

    fpage.goto(BASE + 'home', wait_until='domcontentloaded')
    wait(fpage, 3200)
    now_ms = int(time.time() * 1000)
    user_obj = {
        'uid': alice_id,
        'email': 'alice@example.com',
        'emailVerified': True,
        'displayName': '小艾',
        'isAnonymous': False,
        'photoURL': None,
        'phoneNumber': None,
        'tenantId': None,
        'providerData': [{'providerId': 'google.com', 'uid': 'e2e-google', 'displayName': '小艾', 'email': 'alice@example.com', 'phoneNumber': None, 'photoURL': None}],
        'stsTokenManager': {'refreshToken': 'fake-refresh', 'accessToken': 'fake-access', 'expirationTime': now_ms + 3600 * 1000},
        '_redirectEventId': None,
        'createdAt': str(now_ms),
        'lastLoginAt': str(now_ms),
        'apiKey': api_key,
        'appName': '[DEFAULT]',
    }
    seeded = fpage.evaluate(
        """async ({apiKey, user}) => {
            const db = await new Promise((resolve, reject) => {
                const req = indexedDB.open('firebaseLocalStorageDb', 1);
                req.onupgradeneeded = () => {
                    if (!req.result.objectStoreNames.contains('firebaseLocalStorage')) {
                        req.result.createObjectStore('firebaseLocalStorage', { keyPath: 'fbase_key' });
                    }
                };
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });
            await new Promise((resolve, reject) => {
                const tx = db.transaction('firebaseLocalStorage', 'readwrite');
                tx.objectStore('firebaseLocalStorage').put({ fbase_key: `firebase:authUser:${apiKey}:[DEFAULT]`, value: user });
                tx.oncomplete = () => resolve(true);
                tx.onerror = () => reject(tx.error);
            });
            db.close();
            return 'seeded';
        }""",
        {'apiKey': api_key, 'user': user_obj},
    )
    check('friends test seeds Firebase persisted user for signed-in UI', seeded == 'seeded')

    fpage.goto(BASE + 'me', wait_until='domcontentloaded')
    fpage.wait_for_selector('[data-testid="menu-friends"]', timeout=15000)
    deadline = time.time() + 8
    menu_text = ''
    while time.time() < deadline:
        menu_text = tid(fpage, 'menu-friends').inner_text()
        if '3' in menu_text and any(c['method'] == 'GET' and c['tail'] == '' for c in f_calls):
            break
        wait(fpage, 250)
    check('signed-in me menu shows friends entry with nudge/request badge', '好友與名片' in menu_text and '3' in menu_text, menu_text.replace('\n', ' | '))
    check('me friends badge fetches overview with Firebase bearer token', any(c['method'] == 'GET' and c['tail'] == '' and c['auth'] == 'Bearer fake-access' for c in f_calls), str([(c['method'], c['tail'], c['auth']) for c in f_calls[:4]]))

    tid(fpage, 'menu-friends').click()
    fpage.wait_for_selector('[data-testid="my-friend-card"]', timeout=10000)
    wait(fpage, 800)
    check('friends screen opens from me with signed-in card and sections', url(fpage) == '/friends' and tid(fpage, 'my-friend-code').inner_text() == 'ALIC-E234' and '小艾' in body(fpage) and '每天讀 30 分鐘' in body(fpage) and '新增好友' in body(fpage))
    check('friends list + incoming + outgoing render with custom cards', tid(fpage, 'friend-row-uid-e2e-bob').count() == 1 and tid(fpage, 'friend-request-uid-e2e-carol').count() == 1 and tid(fpage, 'friend-outgoing-uid-e2e-dave').count() == 1 and '阿博' in tid(fpage, 'friend-row-uid-e2e-bob').inner_text() and '小美' in tid(fpage, 'friend-request-uid-e2e-carol').inner_text() and '大衛' in tid(fpage, 'friend-outgoing-uid-e2e-dave').inner_text(), body(fpage)[:600])
    check('nudge inbox shows messages, unread count and read markers', tid(fpage, 'nudges-unread-count').inner_text() == '2 則未讀' and tid(fpage, 'nudges-read-all').count() == 1 and '一起去讀書吧！' in tid(fpage, 'nudge-1790000200000-aaaaaaaa').inner_text() and '已讀' in tid(fpage, 'nudge-1790000000000-cccccccc').inner_text() and tid(fpage, 'nudge-unread-1790000200000-aaaaaaaa').count() == 1, body(fpage)[:800])
    check('web notification card explains background notifications are Android-app only', tid(fpage, 'friends-notify-card').count() == 1 and 'Web 版不支援背景通知' in tid(fpage, 'friends-notify-card').inner_text() and '僅 Android App' in body(fpage) and tid(fpage, 'friends-notify-toggle').count() == 0, tid(fpage, 'friends-notify-card').inner_text()[:300] if tid(fpage, 'friends-notify-card').count() else 'missing')
    check('friends tab is highlighted under me', tid(fpage, 'tab-me').count() == 1)
    shot(fpage, 'friends-dashboard.png')

    # Tap the friend-code row to copy it (expo-clipboard web implementation).
    check('my friend code row is a click-to-copy control', tid(fpage, 'my-friend-code-copy').count() == 1 and '點一下複製' in tid(fpage, 'my-friend-code-copy').inner_text(), tid(fpage, 'my-friend-code-copy').inner_text() if tid(fpage, 'my-friend-code-copy').count() else 'missing')
    tid(fpage, 'my-friend-code-copy').click()
    wait(fpage, 500)
    clipboard_text = fpage.evaluate("() => navigator.clipboard.readText()")
    check('clicking friend code copies it to the clipboard and shows feedback', clipboard_text == 'ALIC-E234' and '已複製好友代碼 ALIC-E234' in body(fpage) and '已複製！' in tid(fpage, 'my-friend-code-copy').inner_text(), f"{clipboard_text!r} | {tid(fpage, 'my-friend-code-copy').inner_text()}")
    shot(fpage, 'friends-code-copied.png')

    # Edit card: validation, preview, save.
    tid(fpage, 'card-edit').click()
    wait(fpage, 500)
    check('card edit sheet opens with existing values and preview', tid(fpage, 'card-name-input').input_value() == '小艾' and tid(fpage, 'card-motto-input').input_value() == '每天讀 30 分鐘' and '編輯名片' in body(fpage))
    tid(fpage, 'card-name-input').fill('')
    tid(fpage, 'card-save').click()
    wait(fpage, 300)
    check('card edit validates empty nickname without calling API', tid(fpage, 'card-edit-error').count() == 1 and '請填寫名片暱稱' in tid(fpage, 'card-edit-error').inner_text() and not any(c['method'] == 'PUT' for c in f_calls))
    tid(fpage, 'card-name-input').fill('小艾艾')
    tid(fpage, 'card-motto-input').fill('會考 5A++，每天讀 30 分鐘')
    tid(fpage, 'card-emoji-0').click()
    tid(fpage, 'card-theme-sky').click()
    wait(fpage, 300)
    shot(fpage, 'friends-edit-card.png')
    tid(fpage, 'card-save').click()
    wait(fpage, 900)
    put_calls = [c for c in f_calls if c['method'] == 'PUT' and c['tail'] == '/card']
    check('card PUT sends custom fields and updates the card', len(put_calls) == 1 and put_calls[0]['auth'] == 'Bearer fake-access' and put_calls[0]['body'] == {'displayName': '小艾艾', 'motto': '會考 5A++，每天讀 30 分鐘', 'emoji': '📚', 'theme': 'sky'}, str(put_calls[-1:]))
    check('card edit sheet closes and my card reflects new values', tid(fpage, 'card-save').count() == 0 and '小艾艾' in tid(fpage, 'my-friend-card').inner_text() and '會考 5A++' in tid(fpage, 'my-friend-card').inner_text() and '📚' in tid(fpage, 'my-friend-card').inner_text(), tid(fpage, 'my-friend-card').inner_text())

    # Add friend by code: local validation, pending, auto-accepted, server error.
    requests_before = len([c for c in f_calls if c['method'] == 'POST' and c['tail'] == '/requests'])
    tid(fpage, 'friend-code-input').fill('ab')
    tid(fpage, 'friend-add-submit').click()
    wait(fpage, 300)
    check('invalid friend code shows local error without API call', tid(fpage, 'friend-add-error').count() == 1 and '請輸入 8 碼好友代碼' in tid(fpage, 'friend-add-error').inner_text() and len([c for c in f_calls if c['method'] == 'POST' and c['tail'] == '/requests']) == requests_before)
    tid(fpage, 'friend-code-input').fill('evee3456')
    check('friend code input auto-formats to XXXX-XXXX', tid(fpage, 'friend-code-input').input_value() == 'EVEE-3456', tid(fpage, 'friend-code-input').input_value())
    tid(fpage, 'friend-add-submit').click()
    wait(fpage, 900)
    check('adding a pending friend sends normalized code and shows outgoing row', any(c['method'] == 'POST' and c['tail'] == '/requests' and c['body'] == {'code': 'EVEE3456'} for c in f_calls) and tid(fpage, 'friend-outgoing-uid-e2e-eve').count() == 1 and '小依' in tid(fpage, 'friend-outgoing-uid-e2e-eve').inner_text() and tid(fpage, 'friend-code-input').input_value() == '', body(fpage)[:700] + ' input=' + tid(fpage, 'friend-code-input').input_value())

    tid(fpage, 'friend-code-input').fill('fran4567')
    tid(fpage, 'friend-add-submit').click()
    wait(fpage, 900)
    check('mutual friend code auto-accepts and adds friend', any(c['method'] == 'POST' and c['tail'] == '/requests' and c['body'] == {'code': 'FRAN4567'} for c in f_calls) and tid(fpage, 'friend-row-uid-e2e-frank').count() == 1 and tid(fpage, 'friend-outgoing-uid-e2e-frank').count() == 0, body(fpage)[:700])

    tid(fpage, 'friend-code-input').fill('nope0000')
    tid(fpage, 'friend-add-submit').click()
    wait(fpage, 700)
    check('unknown friend code shows server error inline', tid(fpage, 'friend-add-error').count() == 1 and '找不到這個好友代碼' in tid(fpage, 'friend-add-error').inner_text() and any(c['method'] == 'POST' and c['tail'] == '/requests' and c['body'] == {'code': 'NOPE0000'} for c in f_calls), body(fpage)[:500])

    # Accept incoming request and cancel outgoing request.
    tid(fpage, 'friend-accept-uid-e2e-carol').click()
    wait(fpage, 900)
    check('accepting incoming request turns requester into friend', any(c['method'] == 'POST' and c['tail'] == '/requests/accept' and c['body'] == {'uid': 'uid-e2e-carol'} for c in f_calls) and tid(fpage, 'friend-request-uid-e2e-carol').count() == 0 and tid(fpage, 'friend-row-uid-e2e-carol').count() == 1, body(fpage)[:700])
    tid(fpage, 'friend-cancel-uid-e2e-dave').click()
    wait(fpage, 900)
    check('cancelling outgoing request removes the waiting row', any(c['method'] == 'POST' and c['tail'] == '/requests/decline' and c['body'] == {'uid': 'uid-e2e-dave'} for c in f_calls) and tid(fpage, 'friend-outgoing-uid-e2e-dave').count() == 0 and tid(fpage, 'friend-outgoing-uid-e2e-eve').count() == 1 and tid(fpage, 'friend-row-uid-e2e-carol').count() == 1, body(fpage)[:700])

    # Friend detail card, then send a custom study nudge.
    tid(fpage, 'friend-open-uid-e2e-bob').click()
    wait(fpage, 500)
    check('friend detail sheet shows full card with nudge/remove actions', '好友名片' in body(fpage) and '一起衝會考' in body(fpage) and tid(fpage, 'friend-detail-nudge').count() == 1 and tid(fpage, 'friend-detail-remove').count() == 1)
    tid(fpage, 'friend-detail-close').click()
    wait(fpage, 400)
    tid(fpage, 'friend-nudge-uid-e2e-bob').click()
    wait(fpage, 500)
    check('nudge sheet opens with preset message for selected friend', '提醒好友讀書' in body(fpage) and '通知 阿博 一起讀書' in body(fpage) and tid(fpage, 'nudge-message-input').input_value() == '一起去讀書吧！')
    tid(fpage, 'nudge-preset-1').click()
    wait(fpage, 200)
    check('nudge preset chip fills the message input', tid(fpage, 'nudge-message-input').input_value() == '現在開始讀 30 分鐘？', tid(fpage, 'nudge-message-input').input_value())
    tid(fpage, 'nudge-message-input').fill('快去讀書吧！')
    wait(fpage, 200)
    shot(fpage, 'friends-nudge.png')
    tid(fpage, 'nudge-send').click()
    wait(fpage, 900)
    check('sending nudge POSTs to friend and closes sheet with toast', any(c['method'] == 'POST' and c['tail'] == '/nudges' and c['body'] == {'toUid': 'uid-e2e-bob', 'message': '快去讀書吧！'} for c in f_calls) and tid(fpage, 'nudge-send').count() == 0 and len(sent_nudges) == 1 and sent_nudges[0]['nudge']['message'] == '快去讀書吧！' and '已提醒 阿博 讀書' in body(fpage), body(fpage)[:600])

    # Mark one nudge read, then mark all read.
    tid(fpage, 'nudge-read-1790000200000-aaaaaaaa').click()
    wait(fpage, 600)
    check('marking one nudge read updates unread count and row', tid(fpage, 'nudges-unread-count').inner_text() == '1 則未讀' and tid(fpage, 'nudge-unread-1790000200000-aaaaaaaa').count() == 0 and any(c['method'] == 'POST' and c['tail'] == '/nudges/read' and c['body'] == {'id': '1790000200000-aaaaaaaa'} for c in f_calls) and tid(fpage, 'nudges-read-all').count() == 1, tid(fpage, 'nudges-unread-count').inner_text())
    tid(fpage, 'nudges-read-all').click()
    wait(fpage, 600)
    check('marking all nudges read clears unread state', tid(fpage, 'nudges-unread-count').inner_text() == '沒有未讀' and tid(fpage, 'nudges-read-all').count() == 0 and any(c['method'] == 'POST' and c['tail'] == '/nudges/read' and c['body'] == {} for c in f_calls), tid(fpage, 'nudges-unread-count').inner_text())

    # Remove friend: cancel then confirm.
    tid(fpage, 'friend-open-uid-e2e-frank').click()
    wait(fpage, 500)
    tid(fpage, 'friend-detail-remove').click()
    wait(fpage, 400)
    check('remove friend first asks for confirmation', tid(fpage, 'friend-remove-confirm-box').count() == 1 and '確定要移除 小法 嗎？' in body(fpage))
    tid(fpage, 'friend-remove-cancel').click()
    wait(fpage, 300)
    check('remove friend cancel keeps friend and restores actions', tid(fpage, 'friend-remove-confirm-box').count() == 0 and tid(fpage, 'friend-detail-nudge').count() == 1)
    tid(fpage, 'friend-detail-remove').click()
    wait(fpage, 300)
    tid(fpage, 'friend-remove-confirm').click()
    wait(fpage, 900)
    check('confirming remove deletes friend and closes detail sheet', any(c['method'] == 'DELETE' and c['tail'] == '/uid-e2e-frank' for c in f_calls) and tid(fpage, 'friend-row-uid-e2e-frank').count() == 0 and tid(fpage, 'friend-detail-nudge').count() == 0 and '小法' not in tid(fpage, 'friend-row-uid-e2e-bob').inner_text(), body(fpage)[:700])

    # Back to "我的": badge should be gone (no incoming requests, no unread nudges) and focus refetches.
    get_count_before = len([c for c in f_calls if c['method'] == 'GET' and c['tail'] == ''])
    tid(fpage, 'tab-me').click()
    wait(fpage, 1500)
    menu_after = tid(fpage, 'menu-friends').inner_text()
    check('returning to me refetches badge and clears it when nothing is pending', url(fpage) == '/me' and len([c for c in f_calls if c['method'] == 'GET' and c['tail'] == '']) > get_count_before and '好友與名片' in menu_after and not re.search(r'\d', menu_after), menu_after.replace('\n', ' | '))

    # Expected test artifacts: the intentional 404 (unknown friend code), the
    # fake-token Firestore requests returning 400, and the Firestore SDK's
    # offline warning after it cannot reach the backend with the fake token.
    unexpected = [l for l in flogs if not (('Failed to load resource' in l and ('400' in l or '404' in l)) or '@firebase/firestore' in l)]
    check('friends flow has no unexpected console/page errors', not unexpected, str(unexpected[:4]))
    check('all friends API calls carried the Firebase bearer token', all(c['auth'] == 'Bearer fake-access' for c in f_calls) and len(f_calls) >= 12, str([(c['method'], c['tail'], c['auth']) for c in f_calls[:6]]))
    fctx.close()


def run_admin_signed_in(browser):
    """Admin account gating via server `/api/admin/me` + KV-backed admin API.

    Seeds Firebase Auth's persisted IndexedDB user in dedicated contexts (the
    real Google popup cannot be automated) and mocks the admin endpoints for
    an admin account and a non-admin account. Backend KV behavior itself is
    covered by sharedBanks.test.ts and live KV checks.
    """
    section('Admin account check via Cloudflare KV (signed-in UI)')
    env = load_env_file(os.path.join(REPO, 'mobile', '.env'))
    api_key = env.get('EXPO_PUBLIC_FIREBASE_API_KEY', '')
    if not api_key:
        print('  (skipped: mobile/.env missing EXPO_PUBLIC_FIREBASE_API_KEY)')
        return

    online_store = [
        {
            'id': '1111111111111111', 'title': '數學複習', 'description': '舊的線上說明', 'author': 'Admin',
            'questionCount': 1, 'subjectIds': ['math'], 'createdAt': 1790000000000, 'updatedAt': 1790000000000,
            'ownerUid': 'uid-e2e-admin', 'ownerEmail': 'admin@example.com', 'ownerName': 'Admin',
            'questions': [{'subjectId': 'math', 'topic': '代數', 'question': '線上舊題', 'options': ['1', '2', '3', '4'], 'answer': 0, 'explanation': ''}],
        },
        {
            'id': '3333333333333333', 'title': '線上共用分類', 'description': '其他同學的題庫', 'author': '小美',
            'questionCount': 1, 'subjectIds': ['english'], 'createdAt': 1789999999000, 'updatedAt': 1789999999000,
            'ownerUid': 'uid-other', 'ownerEmail': 'other@example.com', 'ownerName': '小美',
            'questions': [{'subjectId': 'english', 'topic': '文法', 'question': 'Online shared classification question', 'options': ['A', 'B', 'C', 'D'], 'answer': 1, 'explanation': ''}],
        },
    ]
    online_calls = []
    online_seq = {'n': 0, 't': 1790000001000}

    def online_summary(p):
        return {
            'id': p['id'], 'title': p['title'], 'description': p['description'], 'author': p['author'],
            'questionCount': len(p['questions']), 'subjectIds': list(dict.fromkeys(q['subjectId'] for q in p['questions'])),
            'createdAt': p['createdAt'], 'updatedAt': p['updatedAt'], 'mine': p['ownerUid'] == 'uid-e2e-admin',
        }

    def make_context(uid, email, display_name, is_admin):
        ctx = browser.new_context(viewport={'width': 480, 'height': 940}, device_scale_factor=2, is_mobile=True, has_touch=True)
        calls = []
        card = {
            'uid': uid, 'code': 'ADMI-N234' if is_admin else 'BOBB-2345', 'displayName': display_name,
            'motto': '', 'emoji': '📚', 'theme': 'teal', 'createdAt': 1790000000000, 'updatedAt': 1790000000000,
        }

        def me_handler(route):
            auth = route.request.headers.get('authorization', '')
            calls.append({'kind': 'me', 'auth': auth})
            if auth != 'Bearer fake-access':
                route.fulfill(status=401, content_type='application/json', body=json.dumps({'error': '請先登入 Google 帳號'}))
                return
            route.fulfill(status=200, content_type='application/json', body=json.dumps({'admin': is_admin}))

        def admin_handler(route):
            req = route.request
            auth = req.headers.get('authorization', '')
            key = req.headers.get('x-admin-key', '')
            calls.append({'kind': 'admin', 'method': req.method, 'url': req.url, 'auth': auth, 'key': key})
            if auth != 'Bearer fake-access':
                route.fulfill(status=401, content_type='application/json', body=json.dumps({'error': '請先登入 Google 帳號'}))
                return
            if not is_admin:
                route.fulfill(status=403, content_type='application/json', body=json.dumps({'error': '此帳號沒有管理員權限'}))
                return
            if req.method == 'GET':
                route.fulfill(status=200, content_type='application/json', body=json.dumps({'banks': [], 'stats': {'total': 0, 'active': 0, 'hidden': 0, 'totalQuestions': 0, 'owners': 0}}))
                return
            route.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True}))

        def friends_handler(route):
            req = route.request
            if req.headers.get('authorization', '') != 'Bearer fake-access':
                route.fulfill(status=401, content_type='application/json', body=json.dumps({'error': '請先登入 Google 帳號'}))
                return
            route.fulfill(status=200, content_type='application/json', body=json.dumps({
                'card': card, 'friends': [], 'incoming': [], 'outgoing': [], 'nudges': [], 'unread': 0,
            }))

        def shared_handler(route):
            req = route.request
            method = req.method
            tail = req.url.split('/api/shared-banks', 1)[1].split('?')[0].strip('/')
            auth = req.headers.get('authorization', '')
            if method != 'GET' and auth != 'Bearer fake-access':
                route.fulfill(status=401, content_type='application/json', body=json.dumps({'error': '請先登入 Google 帳號'}))
                return
            try:
                payload = json.loads(req.post_data or '{}')
            except Exception:
                payload = {}
            online_calls.append({'method': method, 'tail': tail, 'body': payload, 'auth': auth})
            if method == 'GET' and not tail:
                banks = [online_summary(p) for p in sorted(online_store, key=lambda p: -p['updatedAt'])]
                route.fulfill(status=200, content_type='application/json', body=json.dumps({'banks': banks, 'total': len(banks)}, ensure_ascii=False))
                return
            if method == 'GET' and tail:
                pack = next((p for p in online_store if p['id'] == tail), None)
                if not pack:
                    route.fulfill(status=404, content_type='application/json', body=json.dumps({'error': '找不到這份共享題庫'}))
                    return
                route.fulfill(status=200, content_type='application/json', body=json.dumps({'bank': {**online_summary(pack), 'questions': pack['questions']}}, ensure_ascii=False))
                return
            if method == 'POST' and not tail:
                online_seq['n'] += 1
                online_seq['t'] += 1000
                pack = {
                    'id': f'{online_seq["n"]:016x}', 'title': payload.get('title', ''), 'description': payload.get('description', ''),
                    'author': payload.get('author', 'Admin'), 'questions': payload.get('questions', []),
                    'createdAt': online_seq['t'], 'updatedAt': online_seq['t'], 'ownerUid': 'uid-e2e-admin',
                    'ownerEmail': 'admin@example.com', 'ownerName': 'Admin',
                }
                online_store.append(pack)
                route.fulfill(status=201, content_type='application/json', body=json.dumps({'bank': online_summary(pack)}, ensure_ascii=False))
                return
            if method == 'PUT' and tail:
                pack = next((p for p in online_store if p['id'] == tail), None)
                if not pack:
                    route.fulfill(status=404, content_type='application/json', body=json.dumps({'error': '找不到這份共享題庫'}))
                    return
                online_seq['t'] += 1000
                pack.update({
                    'title': payload.get('title', ''), 'description': payload.get('description', ''),
                    'author': payload.get('author', 'Admin'), 'questions': payload.get('questions', []),
                    'updatedAt': online_seq['t'],
                })
                route.fulfill(status=200, content_type='application/json', body=json.dumps({'bank': online_summary(pack)}, ensure_ascii=False))
                return
            route.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True}))

        ctx.route(re.compile(r'.*/api/admin/me.*'), me_handler)
        ctx.route(re.compile(r'.*/api/admin/shared-banks.*'), admin_handler)
        ctx.route(re.compile(r'.*/api/shared-banks.*'), shared_handler)
        ctx.route(re.compile(r'.*/api/friends.*'), friends_handler)
        page = ctx.new_page()
        logs = []
        page.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
        page.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
        return ctx, page, logs, calls

    def seed(page, uid, email, display_name):
        now_ms = int(time.time() * 1000)
        user_obj = {
            'uid': uid, 'email': email, 'emailVerified': True, 'displayName': display_name,
            'isAnonymous': False, 'photoURL': None, 'phoneNumber': None, 'tenantId': None,
            'providerData': [{'providerId': 'google.com', 'uid': 'e2e-google', 'displayName': display_name, 'email': email, 'phoneNumber': None, 'photoURL': None}],
            'stsTokenManager': {'refreshToken': 'fake-refresh', 'accessToken': 'fake-access', 'expirationTime': now_ms + 3600 * 1000},
            '_redirectEventId': None, 'createdAt': str(now_ms), 'lastLoginAt': str(now_ms),
            'apiKey': api_key, 'appName': '[DEFAULT]',
        }
        page.evaluate(
            """async ({apiKey, user}) => {
                const db = await new Promise((resolve, reject) => {
                    const req = indexedDB.open('firebaseLocalStorageDb', 1);
                    req.onupgradeneeded = () => {
                        if (!req.result.objectStoreNames.contains('firebaseLocalStorage')) {
                            req.result.createObjectStore('firebaseLocalStorage', { keyPath: 'fbase_key' });
                        }
                    };
                    req.onsuccess = () => resolve(req.result);
                    req.onerror = () => reject(req.error);
                });
                await new Promise((resolve, reject) => {
                    const tx = db.transaction('firebaseLocalStorage', 'readwrite');
                    tx.objectStore('firebaseLocalStorage').put({ fbase_key: `firebase:authUser:${apiKey}:[DEFAULT]`, value: user });
                    tx.oncomplete = () => resolve(true);
                    tx.onerror = () => reject(tx.error);
                });
                db.close();
                return 'seeded';
            }""",
            {'apiKey': api_key, 'user': user_obj},
        )

    # Authorized admin account (server returns admin: true from mocked KV check).
    actx, apage, alogs, acalls = make_context('uid-e2e-admin', 'admin@example.com', 'Admin', True)
    apage.goto(BASE + 'home', wait_until='domcontentloaded')
    wait(apage, 2500)
    seed(apage, 'uid-e2e-admin', 'admin@example.com', 'Admin')
    apage.goto(BASE + 'me', wait_until='domcontentloaded')
    apage.wait_for_selector('[data-testid="menu-admin"]', timeout=15000)
    wait(apage, 500)
    check('signed-in admin sees admin menu after server admin check', tid(apage, 'menu-admin').count() == 1 and '共享題庫管理後台' in tid(apage, 'menu-admin').inner_text() and any(c['kind'] == 'me' and c['auth'] == 'Bearer fake-access' for c in acalls), str(acalls[:4]))
    tid(apage, 'menu-admin').click()
    apage.wait_for_selector('[data-testid="admin-stats"]', timeout=15000)
    wait(apage, 500)
    t = body(apage)
    admin_calls = [c for c in acalls if c['kind'] == 'admin' and c['method'] == 'GET' and '/shared-banks' in c['url']]
    check('admin page auto-authenticates with Bearer token (no key input needed)', url(apage) == '/admin' and '管理後台' in t and tid(apage, 'admin-stats').count() == 1 and tid(apage, 'admin-logout').count() == 0 and '以金鑰登入管理後台' not in t, t[:400])
    check('admin account API used Authorization Bearer, not X-Admin-Key', bool(admin_calls) and all(c['auth'] == 'Bearer fake-access' and not c['key'] for c in admin_calls), str(admin_calls[:3]))

    # Online shared-bank classification shared by offline decks + whole-bank upload.
    st_share = state(apage)
    share_now = int(time.time() * 1000)
    st_share['customQuestions'] = [
        {'id': 'sf-m1', 'subjectId': 'math', 'topic': '數與數線', 'bank': '數學複習', 'question': '分享篩選數學題一', 'options': ['1', '2', '3', '4'], 'answer': 0, 'explanation': '', 'source': 'manual', 'model': '', 'createdAt': share_now, 'updatedAt': share_now},
        {'id': 'sf-m2', 'subjectId': 'math', 'topic': '一元一次方程式', 'bank': '數學複習', 'question': '分享篩選數學題二', 'options': ['1', '2', '3', '4'], 'answer': 1, 'explanation': '', 'source': 'manual', 'model': '', 'createdAt': share_now + 1, 'updatedAt': share_now + 1},
        {'id': 'sf-e1', 'subjectId': 'english', 'topic': '現在完成式', 'bank': '英文衝刺', 'question': 'Share filter English question', 'options': ['A', 'B', 'C', 'D'], 'answer': 2, 'explanation': '', 'source': 'manual', 'model': '', 'createdAt': share_now + 2, 'updatedAt': share_now + 2},
        {'id': 'sf-u1', 'subjectId': 'math', 'topic': '', 'bank': '', 'question': '未分類上傳測試題', 'options': ['1', '2', '3', '4'], 'answer': 0, 'explanation': '', 'source': 'manual', 'model': '', 'createdAt': share_now + 3, 'updatedAt': share_now + 3},
    ]
    apage.evaluate("(st) => localStorage.setItem('capreview.state.v1', JSON.stringify(st))", st_share)
    apage.goto(BASE + 'mybank', wait_until='domcontentloaded')
    apage.wait_for_selector('[data-testid="bank-online-catalog"]', timeout=15000)
    wait(apage, 700)
    t_share = body(apage)
    check('my bank syncs online shared-bank categories and owned account banks', '已同步線上分類 2 本・我的 1 本' in tid(apage, 'bank-online-catalog').inner_text(), tid(apage, 'bank-online-catalog').inner_text())
    online_only_chip = apage.locator('[data-testid^="bank-deck-"]:visible').filter(has_text='線上共用分類').first
    check('online-only classification appears as an offline bank filter with zero count', online_only_chip.count() == 1 and '0' in online_only_chip.inner_text() and '數學複習' in tid(apage, 'bank-deck-0').inner_text() and '2' in tid(apage, 'bank-deck-0').inner_text(), t_share[:900])
    online_only_chip.click()
    wait(apage, 300)
    check('selecting an online-only bank classification shows guidance empty state', tid(apage, 'bank-filter-empty').count() == 1 and '線上共用分類' in tid(apage, 'bank-filter-empty').inner_text() and '這是線上題庫分類' in tid(apage, 'bank-filter-empty').inner_text(), body(apage)[:700])
    tid(apage, 'bank-add-manual').click()
    wait(apage, 400)
    check('new offline question defaults to the selected online classification', tid(apage, 'manual-bank').input_value() == '線上共用分類', tid(apage, 'manual-bank').input_value())
    tid(apage, 'manual-subject-math').click()
    tid(apage, 'manual-topic').fill('線上分類共用測試')
    tid(apage, 'manual-question').fill('線上分類共用測試題')
    for i, opt in enumerate(['1', '2', '3', '4']):
        tid(apage, f'manual-option-{i}').fill(opt)
    tid(apage, 'manual-answer-1').click()
    tid(apage, 'manual-save').click()
    wait(apage, 600)
    new_online_q = next(q for q in state(apage)['customQuestions'] if q['question'] == '線上分類共用測試題')
    check('manual question stores the online classification as its offline bank', new_online_q.get('bank') == '線上共用分類' and '題庫・線上共用分類' in body(apage) and '開始練習・「線上共用分類」（1 題）' in body(apage), str(new_online_q)[:400])
    tid(apage, 'bank-deck-all').click()
    wait(apage, 250)

    tid(apage, 'bank-open-share').click()
    apage.wait_for_selector('[data-testid="share-title"]', timeout=15000)
    apage.wait_for_selector('[data-testid="share-mode-1111111111111111"]', timeout=15000)
    wait(apage, 500)
    t_share = body(apage)
    check('share modal uploads a whole offline bank instead of picking questions', tid(apage, 'share-filter-all').count() == 0 and tid(apage, 'share-select-all').count() == 0 and tid(apage, 'share-question-sf-m1').count() == 0 and apage.locator('[data-testid^="share-bank-"]:visible').count() == 4, t_share[:800])
    check('share title follows the selected offline bank classification', tid(apage, 'share-title').input_value() == '數學複習' and not tid(apage, 'share-title').is_editable() and '將整本上傳離線題庫「數學複習」共 2 題' in tid(apage, 'share-summary').inner_text() and '科目：數學' in tid(apage, 'share-summary').inner_text(), tid(apage, 'share-summary').inner_text())
    tid(apage, 'share-mode-1111111111111111').click()
    wait(apage, 350)
    check('selecting an owned online bank matches the same-named offline bank', tid(apage, 'share-title').input_value() == '數學複習' and tid(apage, 'share-description').input_value() == '舊的線上說明' and '更新模式' in tid(apage, 'share-summary').inner_text(), tid(apage, 'share-summary').inner_text())
    tid(apage, 'share-description').fill('更新後的線上說明（整本上傳）')
    tid(apage, 'share-publish').click()
    wait(apage, 900)
    put_calls = [c for c in online_calls if c['method'] == 'PUT' and c['tail'] == '1111111111111111']
    put_qs = put_calls[-1]['body'].get('questions', []) if put_calls else []
    check('updating owned online bank uploads the whole same-named offline bank', len(put_calls) == 1 and put_calls[0]['body'].get('title') == '數學複習' and '整本上傳' in put_calls[0]['body'].get('description', '') and len(put_qs) == 2 and sorted(q['question'] for q in put_qs) == ['分享篩選數學題一', '分享篩選數學題二'] and all('bank' not in q for q in put_qs), str(put_calls[-1:])[:700])
    check('update closes share modal and confirms whole-bank update', tid(apage, 'share-title').count() == 0 and '已更新共享題庫「數學複習」' in body(apage), body(apage)[:400])

    tid(apage, 'bank-open-share').click()
    apage.wait_for_selector('[data-testid="share-title"]', timeout=15000)
    wait(apage, 450)
    apage.locator('[data-testid^="share-bank-"]:visible').filter(has_text='英文衝刺').first.click()
    wait(apage, 300)
    check('switching offline bank updates whole-bank upload title and subjects', tid(apage, 'share-title').input_value() == '英文衝刺' and not tid(apage, 'share-title').is_editable() and '將整本上傳離線題庫「英文衝刺」共 1 題' in tid(apage, 'share-summary').inner_text() and '科目：英文' in tid(apage, 'share-summary').inner_text(), tid(apage, 'share-summary').inner_text())
    apage.locator('[data-testid^="share-bank-"]:visible').filter(has_text='未分類').first.click()
    wait(apage, 300)
    check('unclassified bank lets user name the new online classification', tid(apage, 'share-title').input_value() == '' and tid(apage, 'share-title').is_editable() and '將整本上傳離線題庫「未分類」共 1 題' in tid(apage, 'share-summary').inner_text(), tid(apage, 'share-summary').inner_text())
    tid(apage, 'share-publish').click()
    wait(apage, 350)
    check('whole-bank upload requires a name for the unclassified bucket', '請填寫線上題庫名稱' in tid(apage, 'share-error').inner_text() and not any(c['method'] == 'POST' for c in online_calls), tid(apage, 'share-error').inner_text())
    tid(apage, 'share-title').fill('會考衝刺')
    wait(apage, 250)
    check('unclassified upload summary previews the new online classification name', '線上分類：會考衝刺' in tid(apage, 'share-summary').inner_text(), tid(apage, 'share-summary').inner_text())
    tid(apage, 'share-publish').click()
    wait(apage, 1000)
    post_calls = [c for c in online_calls if c['method'] == 'POST']
    post_qs = post_calls[-1]['body'].get('questions', []) if post_calls else []
    moved_q = next(q for q in state(apage)['customQuestions'] if q['id'] == 'sf-u1')
    check('uploading an unclassified offline bank sends the whole bank as one online pack', len(post_calls) == 1 and post_calls[0]['body'].get('title') == '會考衝刺' and len(post_qs) == 1 and post_qs[0]['question'] == '未分類上傳測試題' and 'bank' not in post_qs[0], str(post_calls[-1:])[:700])
    check('uploading unclassified bank reclassifies local questions to the online classification name', moved_q.get('bank') == '會考衝刺' and moved_q.get('updatedAt', 0) > share_now + 3 and '已分享整本題庫「會考衝刺」' in body(apage), str(moved_q)[:400])
    check('new online classification appears in offline bank filters and synced catalog', '已同步線上分類 3 本・我的 2 本' in tid(apage, 'bank-online-catalog').inner_text() and '1' in apage.locator('[data-testid^="bank-deck-"]:visible').filter(has_text='會考衝刺').first.inner_text(), tid(apage, 'bank-online-catalog').inner_text())
    cached_catalog = apage.evaluate("() => localStorage.getItem('capreview.bankCatalog.v1') || ''")
    check('online classification catalog is cached for offline use', '會考衝刺' in cached_catalog and '線上共用分類' in cached_catalog, cached_catalog[:300])

    unexpected_a = [l for l in alogs if not ('@firebase/firestore' in l or ('Failed to load resource' in l and ('400' in l or '404' in l)))]
    check('admin account flow has no unexpected console/page errors', not unexpected_a, str(unexpected_a[:4]))
    actx.close()

    # Non-admin signed-in Google account: menu hidden; /admin denied by server.
    bctx, bpage, blogs, bcalls = make_context('uid-e2e-bob', 'bob@example.com', 'Bob', False)
    bpage.goto(BASE + 'home', wait_until='domcontentloaded')
    wait(bpage, 2500)
    seed(bpage, 'uid-e2e-bob', 'bob@example.com', 'Bob')
    bpage.goto(BASE + 'me', wait_until='domcontentloaded')
    bpage.wait_for_selector('[data-testid="menu-friends"]', timeout=15000)
    wait(bpage, 2000)
    check('non-admin account does not see admin menu', tid(bpage, 'menu-admin').count() == 0 and any(c['kind'] == 'me' and c['auth'] == 'Bearer fake-access' for c in bcalls), str(bcalls[:5]))
    bpage.goto(BASE + 'admin', wait_until='domcontentloaded')
    bpage.wait_for_selector('[data-testid="admin-account-gate"]', timeout=15000)
    bpage.wait_for_selector('[data-testid="admin-login-error"]', timeout=15000)
    wait(bpage, 300)
    t = body(bpage)
    denied_calls = [c for c in bcalls if c['kind'] == 'admin' and c['method'] == 'GET' and '/shared-banks' in c['url']]
    check('non-admin admin page shows KV-denied gate', url(bpage) == '/admin' and '僅限管理員帳號進入' in t and '此帳號沒有管理員權限' in t, t[:500])
    check('non-admin admin gate has retry + web key fallback', tid(bpage, 'admin-account-retry').count() == 1 and tid(bpage, 'admin-key-fallback').count() == 1 and tid(bpage, 'admin-key').count() == 1, t[:500])
    check('non-admin admin API called with Bearer token and received 403', bool(denied_calls) and all(c['auth'] == 'Bearer fake-access' and not c['key'] for c in denied_calls), str(denied_calls[:3]))
    shot(bpage, 'admin-account-denied.png')
    unexpected_b = [l for l in blogs if not ('@firebase/firestore' in l or ('Failed to load resource' in l and ('400' in l or '403' in l or '404' in l)))]
    check('non-admin admin flow has no unexpected console/page errors', not unexpected_b, str(unexpected_b[:4]))
    bctx.close()


def main():
    global OUT, PORT, BASE
    ap = argparse.ArgumentParser(description='Playwright E2E checks for the CAPReview Expo app (mobile/).')
    ap.add_argument('--shots', metavar='DIR', help='folder for screenshots (default: a temporary folder)')
    ap.add_argument('--port', type=int, default=8766, help='local port for the static server (default 8766)')
    args = ap.parse_args()

    if not os.path.exists(os.path.join(ROOT, 'index.html')):
        print(f'Missing web export at {ROOT}. Run first:  cd mobile && npx expo export --platform web --output-dir dist-web')
        sys.exit(2)
    OUT = os.path.abspath(args.shots) if args.shots else tempfile.mkdtemp(prefix='capreview_expo_shots_')
    os.makedirs(OUT, exist_ok=True)
    PORT = args.port
    BASE = f'http://127.0.0.1:{PORT}/'
    print(f'Expo web export: {ROOT}')
    print(f'Screenshots: {OUT}')
    print(f'Today: {TODAY_ISO} | countdown: {EXAM_DAYS} days to {EXAM_TEXT}')

    server = start_server(PORT)
    try:
        run()
    except Exception as e:
        FAIL.append('EXCEPTION')
        print('\nEXCEPTION:', e)
        traceback.print_exc()
    finally:
        server.shutdown()
    print(f"\n==== {len(PASS)} passed / {len(FAIL)} failed ====")
    if FAIL:
        print('FAILED:', FAIL)
        sys.exit(1)


if __name__ == '__main__':
    main()
