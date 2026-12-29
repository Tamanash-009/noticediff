import os,pathlib,sys,re, json, tempfile
from playwright.sync_api import sync_playwright, expect
from reportlab.pdfgen import canvas

BASE=os.environ.get("ND_URL","http://127.0.0.1:4173")
base_mode=os.environ.get("ND_BASELINE")=="1"
tests=0
out=pathlib.Path(tempfile.mkdtemp(prefix="noticediff-regression-"))
errors=[]
blocked=[]
def check(msg,condition):
    global tests
    assert condition(), msg
    tests+=1
    print("PASS",msg,flush=True)

def verify(page,q):
    page.locator("#entity-lookup-input").fill(q)
    page.locator("#entity-lookup-input").press("Enter")

def compare(page,a,b):
    page.locator("#notice-a-textarea").fill(a)
    page.locator("#notice-b-textarea").fill(b)
    page.get_by_role("button",name="Compare notices",exact=True).last.click()
    page.locator("#results-heading").wait_for()

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"),args=["--no-sandbox","--disable-dev-shm-usage"])
    ctx=browser.new_context(viewport={"width":1280,"height":800},accept_downloads=True)
    page=ctx.new_page()
    page.on("pageerror",lambda err:errors.append(str(err)))
    page.on("console",lambda msg:blocked.append(msg.text) if "Content Security Policy" in msg.text else None)
    page.goto(BASE+"/#compare",wait_until="domcontentloaded",timeout=30000)
    page.locator("#notice-a-textarea").wait_for()
    page.get_by_role("button",name="Abbreviated correction",exact=True).click()
    page.locator("#results-heading").wait_for()
    page.locator("#notice-a-textarea").fill("Group 1 lab Tuesday 11:00, Lab C.")
    if base_mode:
        assert page.locator("#results-heading").count()==1
        assert page.get_by_role("button",name="TXT",exact=True).count()
        print("BASELINE stale result and TXT control reproduced")
        compare(page,"Group 31 Physics Lab, Friday 10:00, Lab A.","Group 31 Physics Lab, Friday 12:00, Lab A.")
        verify(page,"Group 3")
        assert page.get_by_text(re.compile('"Group 3" appears in both')).count()
        print("BASELINE false Group3/31 lookup reproduced")
        browser.close(); sys.exit(0)
    check("edit A clears results",lambda:page.locator("#results-heading").count()==0 and page.get_by_text("Inputs changed.",exact=False).count()==1)
    check("edit A removes TXT/export control",lambda:page.get_by_role("button",name="TXT",exact=True).count()==0)
    check("old success status disappears",lambda:page.get_by_text(re.compile("reconciled locally in"),exact=False).count()==0)
    page.get_by_role("button",name="Abbreviated correction",exact=True).click()
    page.locator("#notice-b-textarea").fill("Group 1 lab Tuesday 11:00, Lab C.")
    check("edit B removes all stale results",lambda:page.locator("#results-heading").count()==0 and page.get_by_role("button",name="TXT",exact=True).count()==0)
    compare(page,"Group 31 Physics Lab, Friday 10:00, Lab A.","Group 31 Physics Lab, Friday 12:00, Lab A.")
    verify(page,"Group 3")
    check("Group3 cannot match Group31",lambda:page.get_by_text(re.compile('"Group 3" is not stated')).count()==1)
    verify(page,"Group 31")
    check("Group31 exact lookup still works",lambda:page.get_by_text(re.compile('"Group 31" appears in both')).count()==1)
    compare(page,"[Page 1]\nGroup 1 Lab Monday 10:00;\n[Page 2]\nRoom 204.","Group 1 Lab Monday 10:00 Room 204.")
    page.get_by_text("Notices are identical",exact=True).wait_for()
    with page.expect_download() as info: page.get_by_role("button",name="TXT",exact=True).click()
    contents=pathlib.Path(info.value.path()).read_text()
    check("actual TXT export cites B page1 only",lambda: not re.search(r"Notice B \(p\. 2\)",contents) and "Notice B (p. 1)" in contents)
    tabs=page.get_by_role("tab")
    tabs.first.focus()
    tabs.first.press("End")
    check("keyboard tab End selects preserved and focuses it",lambda:tabs.last.get_attribute("aria-selected")=="true" and tabs.last.get_attribute("tabindex")=="0")
    check("tabpanel exposes matching aria",lambda:page.get_by_role("tabpanel").get_attribute("aria-labelledby")=="result-tab-kept")
    check("preserved tab actually shows B evidence",lambda: page.get_by_role("tabpanel").get_by_text("Room 204",exact=False).count()>0)
    tabs.last.press("ArrowRight")
    check("keyboard arrow wraps to first tab",lambda:tabs.first.get_attribute("aria-selected")=="true")
    page.locator("#notice-a-textarea").fill("")
    page.get_by_role("button",name="Compare notices",exact=True).last.click()
    check("empty input gives error without stale result",lambda:page.get_by_role("alert").get_by_text("Notice A is empty",exact=False).count()==1 and page.locator("#results-heading").count()==0)
    check("both file inputs named",lambda:page.get_by_label("Upload file for Notice A").count()==1 and page.get_by_label("Upload file for Notice B").count()==1)
    page.get_by_role("button",name="Install app",exact=True).first.click()
    check("install button always reveals guidance",lambda:page.get_by_role("dialog").get_by_role("heading",name="Install NoticeDiff").count()==1)
    page.get_by_role("button",name="Close install dialog").click()
    # Real synthetic PDF upload and CSP check.
    a=out/"a-fixture.pdf"; c=canvas.Canvas(str(a)); c.drawString(60,740,"Group 4 Physics Lab, Thu 14:00, Lab D."); c.showPage(); c.drawString(60,740,"Project submission deadline 20 February."); c.save()
    page.locator("#notice-a-file").set_input_files(str(a))
    expect(page.locator("#notice-a-textarea")).to_have_value(re.compile("Group 4 Physics Lab"),timeout=25000)
    check("actual text PDF worker reads uploaded file under CSP",lambda:"Group 4 Physics Lab" in page.locator("#notice-a-textarea").input_value() and "Project submission deadline" in page.locator("#notice-a-textarea").input_value())
    page.locator("#notice-b-file").set_input_files({"name":"correction.txt","mimeType":"text/plain","buffer":b"Correction: Group 4 Physics Lab moves to Lab E."})
    expect(page.locator("#notice-b-textarea")).to_have_value(re.compile("Lab E"),timeout=10000)
    page.get_by_role("button",name="Compare notices",exact=True).last.click()
    page.locator("#results-heading").wait_for()
    check("PDF/TXT comparison rendered",lambda:page.get_by_text("Lab E",exact=False).count()>0)
    manifest=page.evaluate("async () => await (await fetch('/manifest.webmanifest')).json()")
    check("portrait lock removed",lambda:manifest.get("orientation")=="any")
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    ctx.set_offline(True)
    page.reload(wait_until="domcontentloaded",timeout=20000)
    page.get_by_role("button",name="Abbreviated correction",exact=True).click(timeout=15000)
    check("cold offline reload and comparison work",lambda:page.locator("#results-heading").count()==1)
    check("no browser errors or CSP violations",lambda:not errors and not blocked)
    ctx.set_offline(False)
    page.set_viewport_size({"width":390,"height":844})
    check("mobile layout fits 390px",lambda:page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"))
    page.screenshot(path=str(out/"verified-mobile.png"),full_page=True)
    browser.close()
    print(f"PASS {tests} browser assertions; errors={errors} CSP={blocked}")
