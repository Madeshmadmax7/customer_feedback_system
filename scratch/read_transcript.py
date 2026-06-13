with open(r'c:\Users\MADDY\OneDrive\Desktop\CSE-4\customer_feedback_intelligent_system\my-project\src\Dashboard.jsx', 'r', encoding='utf-8') as f:
    for idx, line in enumerate(f):
      if 'alert' in line:
          print(f"L{idx+1}: {line.strip()}")
