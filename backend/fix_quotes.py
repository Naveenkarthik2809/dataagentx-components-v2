import re, sys

path = '/home/steephan/dataagentx-backend/backend/app/temporal/workflows/pipeline_extraction.py'
with open(path, 'r') as f:
    content = f.read()

# Check what the em-dash looks like in the file
idx = content.find('" \xe2\x80\x94')
with open('/home/steephan/dataagentx-backend/backend/fix_result.txt', 'w') as out:
    out.write(f"em-dash search at index: {idx}\n")
    
    # Try plain dash
    idx2 = content.find('}" \xe2\x80\x94')
    out.write(f"pattern with brace: {idx2}\n")
    
    # Show a sample around line 251
    lines = content.split('\n')
    out.write(f"Line 251: {lines[250]}\n")
    out.write(f"Line 251 repr: {repr(lines[250])}\n")
    
    # Try the regex
    pattern = r"""f'"(\{[^}]+\})" \u2014"""
    matches = re.findall(pattern, content)
    out.write(f"Unicode matches: {len(matches)}\n")
    
    # Apply replacement
    replacement = r"f'{\1} \u2014"
    new_content = re.sub(pattern, replacement, content)
    out.write(f"Content changed: {new_content != content}\n")

with open(path, 'w', newline='\n') as f:
    f.write(new_content)
