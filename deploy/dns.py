"""Point shmuel.tech, www, blog, radar and voice at the personal VM, and cloud at the Oracle server.

Runs on the VM, whose static address is the one Namecheap's API accepts.
deploy/deploy.sh dns sends the /hosting credentials on standard input.
Namecheap replaces the whole record set on every write, so every other
record is read first and sent back unchanged.
"""
import json
import re
import sys
import urllib.parse
import urllib.request

VM = "35.209.238.249"
# safe-phone/infra/oracle: the trial server's address until the free server takes over.
CLOUD = "84.13.84.171"
OURS = {name: VM for name in ("@", "www", "blog", "www.blog", "radar", "voice")} | {"cloud": CLOUD}

creds = json.load(sys.stdin)
base = dict(ApiUser=creds["NAMECHEAP_API_USER"], ApiKey=creds["NAMECHEAP_API_KEY"],
            UserName=creds["NAMECHEAP_API_USER"], ClientIp=VM, SLD="shmuel", TLD="tech")


def call(command, **extra):
    data = urllib.parse.urlencode({**base, "Command": command, **extra}).encode()
    reply = urllib.request.urlopen("https://api.namecheap.com/xml.response", data, timeout=60).read().decode()
    if 'Status="OK"' not in reply:
        sys.exit(f"{command} failed: {re.findall(r'<Error[^>]*>([^<]*)', reply)}")
    return reply


reply = call("namecheap.domains.dns.getHosts")
email = re.search(r'EmailType="([^"]*)"', reply).group(1)
hosts = [dict(re.findall(r'(\w+)="([^"]*)"', tag)) for tag in re.findall(r"<host ([^>]*)/>", reply)]
records = [(h["Name"], h["Type"], h["Address"], h["MXPref"], h["TTL"]) for h in hosts if h["Name"] not in OURS]
records += [(name, "A", address, "10", "300") for name, address in sorted(OURS.items())]
fields = {"EmailType": email}
for i, (name, kind, address, pref, ttl) in enumerate(records, 1):
    fields.update({f"HostName{i}": name, f"RecordType{i}": kind, f"Address{i}": address,
                   f"MXPref{i}": pref, f"TTL{i}": ttl})
call("namecheap.domains.dns.setHosts", **fields)
print(f"wrote {len(records)} records; {', '.join(f'{name} -> {address}' for name, address in sorted(OURS.items()))}")
