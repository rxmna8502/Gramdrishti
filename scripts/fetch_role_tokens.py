import urllib.request
import json
import time
import re
import os

emails = [
    'admin@platform.local',
    'surveyor@platform.local',
    'analyst@platform.local',
    'aioperator@platform.local',
    'auditor@platform.local'
]

tokens = {}
os.makedirs('var', exist_ok=True)

for email in emails:
    req = urllib.request.Request(
        'http://localhost:8080/api/v1/auth/email/login',
        data=json.dumps({'email': email}).encode(),
        headers={'Content-Type': 'application/json'}
    )
    res = urllib.request.urlopen(req)
    login_data = json.loads(res.read())
    cid = login_data['data']['challengeId']
    
    time.sleep(0.6)
    
    mail_res = urllib.request.urlopen('http://localhost:8025/api/v1/messages')
    mail_data = json.loads(mail_res.read())
    code = None
    for msg in mail_data.get('messages', []):
        to_addr = msg['To'][0]['Address'] if msg.get('To') else ''
        if to_addr.lower() == email.lower():
            m = re.search(r'code is:\s*(\d{6})', msg['Snippet'])
            if m:
                code = m.group(1)
                break
    
    if not code:
        code = re.search(r'code is:\s*(\d{6})', mail_data['messages'][0]['Snippet']).group(1)
        
    vreq = urllib.request.Request(
        'http://localhost:8080/api/v1/auth/email/verify',
        data=json.dumps({'challengeId': cid, 'code': code}).encode(),
        headers={'Content-Type': 'application/json'}
    )
    vres = urllib.request.urlopen(vreq)
    tdata = json.loads(vres.read())['data']
    
    preq = urllib.request.Request(
        'http://localhost:8080/api/v1/users/me',
        headers={'Authorization': 'Bearer ' + tdata['accessToken']}
    )
    pres = urllib.request.urlopen(preq)
    prof = json.loads(pres.read())['data']
    
    tokens[email] = {
        'token': tdata,
        'profile': prof
    }
    username = prof['username']
    roles = prof['roles']
    print(f'Successfully authenticated {email} -> {username} (Roles: {roles})')

with open('var/role_tokens.json', 'w') as f:
    json.dump(tokens, f, indent=2)

print('All 5 role tokens persisted to var/role_tokens.json')
