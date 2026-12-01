"""Generate SAMPLE tender PDFs for testing. Fictional buyers, fictional values. Not real tenders."""
import datetime as dt, sys, textwrap
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

OUT = sys.argv[1] if len(sys.argv) > 1 else "."
today = dt.date.today()

def d(days, time="10:00"):
    x = today + dt.timedelta(days=days)
    return f"{x.day} {x.strftime('%B %Y')} at {time} hours East Africa Time"

def write(name, pages):
    c = canvas.Canvas(f"{OUT}/{name}", pagesize=A4)
    w, h = A4
    for title, lines in pages:
        c.setFont("Helvetica-Bold", 9); c.drawString(40, h - 30, "SAMPLE DOCUMENT FOR TESTING - NOT A REAL TENDER")
        c.setFont("Helvetica-Bold", 13); c.drawString(40, h - 60, title)
        c.setFont("Helvetica", 10.5)
        y = h - 90
        for ln in lines:
            for part in textwrap.wrap(ln, 95) or [""]:
                c.drawString(40, y, part); y -= 15
            y -= 4
        c.showPage()
    c.save()

write("SAMPLE_classroom_block.pdf", [
 ("SAMPLE MUNICIPAL COUNCIL (SAMPLE)", [
  "INVITATION FOR TENDERS",
  "Tender No. SAMPLE/LGA/W/01",
  "Construction of a two-classroom block at Sample Primary School.",
  "1. The Sample Municipal Council invites sealed bids from eligible contractors registered",
  "with the Contractors Registration Board (CRB) as Building Contractors Class VI and above.",
  "2. Bidding will be conducted through National Competitive Tendering.",
  f"3. The deadline for bid submission is {d(20)}.",
  "4. Bids shall be submitted through the National e-Procurement System of Tanzania (NeST).",
 ]),
 ("SECTION II - BID DATA SHEET", [
  "ITB 4.1  Joint ventures are not mentioned in this Bid Data Sheet.",
  "ITB 11.1 The Bidder shall submit with its bid a valid Tax Clearance Certificate issued by TRA.",
  "ITB 11.2 The Bidder shall submit a copy of the Certificate of Incorporation or Business Registration.",
  "ITB 19.1 The Bidder shall furnish a Bid-Securing Declaration. A bank guarantee is not required.",
  f"ITB 7.4  A site visit will be held on {d(7)}. Attendance at the site visit is mandatory.",
  f"ITB 22.1 The deadline for bid submission is {d(20)}.",
  "ITB 18.1 The bid validity period shall be 120 days.",
 ]),
 ("SECTION III - EVALUATION AND QUALIFICATION CRITERIA", [
  "2.1 Experience: The Bidder shall have completed at least one (1) contract of a similar nature",
  "and complexity with a value of not less than TZS 200,000,000 within the last five (5) years.",
  "2.2 Financial capacity: Minimum average annual construction turnover of TZS 400,000,000,",
  "calculated over the last three (3) years.",
  "2.3 Key personnel: One Civil Engineer registered with ERB with at least 5 years of experience.",
  "2.4 Equipment: One concrete mixer (owned or leased).",
 ]),
])

write("SAMPLE_gravel_road.pdf", [
 ("SAMPLE RURAL ROADS AGENCY (SAMPLE)", [
  "INVITATION FOR TENDERS - Tender No. SAMPLE/RRA/W/02",
  "Rehabilitation of 3 km gravel road, Sample District, Pwani Region.",
  "Eligible bidders are contractors registered with CRB as Civil Works Contractors Class V and above.",
  "Joint ventures are allowed. Each partner shall be registered with CRB.",
  f"The deadline for bid submission is {d(10, '11:00')}.",
 ]),
 ("SECTION II - BID DATA SHEET", [
  "ITB 19.1 The Bidder shall furnish a bid security in the form of a bank guarantee of TZS 6,000,000.",
  "ITB 11.1 The Bidder shall submit a valid Tax Clearance Certificate.",
 ]),
 ("SECTION III - EVALUATION AND QUALIFICATION CRITERIA", [
  "2.1 The Bidder shall have completed at least two (2) contracts of road works, each with a value",
  "of not less than TZS 500,000,000, within the last five (5) years.",
  "2.2 Minimum average annual turnover of TZS 1,200,000,000 over the last three (3) years.",
  "2.3 Access to credit facilities of not less than TZS 300,000,000.",
  "2.4 Equipment: one motor grader and one vibrating roller (owned or leased).",
 ]),
])

write("SAMPLE_water_pipeline.pdf", [
 ("SAMPLE WATER AUTHORITY (SAMPLE)", [
  "INVITATION FOR TENDERS - Tender No. SAMPLE/WA/W/03",
  "Water supply pipeline extension (1.2 km), Sample Ward, Dar es Salaam.",
  "Bidders shall be registered with CRB as Civil Works Contractors Class VI and above.",
  f"The deadline for bid submission is {d(25)}.",
  "This tender is reserved for registered special groups (women, youth and persons with disabilities).",
 ]),
 ("SECTION III - QUALIFICATION", [
  "2.1 The Bidder shall submit a valid Tax Clearance Certificate and a valid NSSF compliance certificate.",
  "2.2 Experience in pipe laying works is required.",
 ]),
])
print("ok")
