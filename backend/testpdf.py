
from pypdf import PdfReader

reader = PdfReader("nafeesa cv.pdf")

page = reader.pages[0]

print("Page details:")
print(page)

print("\nExtracted text:")
print(page.extract_text(extraction_mode="layout"))

print("\nResources:")
print(page.get("/Resources"))
