"""Подпись для App Store через ключ App Store Connect (без Mac и без Xcode-аккаунта).

python3 asc.py check     — проверяет ключ и находит приложение
python3 asc.py prepare   — создаёт сертификат Apple Distribution и профиль App Store (файлы в $RUNNER_TEMP/sign)
python3 asc.py cleanup   — удаляет созданные в этом запуске сертификат и профиль (готовая сборка от этого не ломается)

Нужны переменные: KEY (путь к .p8), KID, ISS, BUNDLE_ID.
"""
import base64, json, os, sys, time, urllib.request, urllib.error
import jwt
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID

API = 'https://api.appstoreconnect.apple.com/v1'
OUT = os.path.join(os.environ.get('RUNNER_TEMP', '/tmp'), 'sign')
os.makedirs(OUT, exist_ok=True)


def token():
    key = open(os.environ['KEY']).read()
    now = int(time.time())
    return jwt.encode({'iss': os.environ['ISS'], 'iat': now, 'exp': now + 1100, 'aud': 'appstoreconnect-v1'},
                      key, algorithm='ES256', headers={'kid': os.environ['KID'], 'typ': 'JWT'})


def call(method, path, body=None):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body else None,
                                 headers={'Authorization': 'Bearer ' + token(), 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            data = json.loads(raw)
        except Exception:
            data = {'raw': raw.decode(errors='replace')[:500]}
        return e.code, data


def err(msg):
    print('::error::' + msg)
    sys.exit(1)


def errors_text(d):
    return '; '.join(f"{x.get('title')}: {x.get('detail')}" for x in d.get('errors', [])) or json.dumps(d)[:400]


def bundle_resource():
    bid = os.environ['BUNDLE_ID']
    st, d = call('GET', f'/bundleIds?filter[identifier]={bid}&limit=5')
    if st == 401:
        err('Apple не принял ключ (401). Проверьте APPLE_API_KEY_ID, APPLE_API_ISSUER_ID и что файл .p8 вставлен целиком.')
    if st == 403:
        err('У ключа не хватает прав (403). Ключ в App Store Connect должен быть с ролью Admin. ' + errors_text(d))
    if st != 200:
        err(f'Ошибка Apple {st}: ' + errors_text(d))
    for x in d.get('data', []):
        if x['attributes']['identifier'] == bid:
            return x
    err(f'В Apple Developer нет идентификатора {bid}. Его нужно создать в Certificates, Identifiers & Profiles → Identifiers.')


def check():
    b = bundle_resource()
    print(f"Ключ работает. Bundle ID найден: {b['attributes']['identifier']} ({b['attributes'].get('name')})")
    st, d = call('GET', f"/apps?filter[bundleId]={os.environ['BUNDLE_ID']}")
    if st == 200 and d.get('data'):
        print('Карточка приложения в App Store Connect найдена:', d['data'][0]['attributes'].get('name'))
    else:
        print('::warning::Карточка приложения в App Store Connect не найдена — без неё загрузка не пройдёт.')


def prepare():
    b = bundle_resource()
    # 1. ключ и запрос на сертификат
    pk = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    csr = (x509.CertificateSigningRequestBuilder()
           .subject_name(x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, 'MADARIJ GitHub'),
                                    x509.NameAttribute(NameOID.EMAIL_ADDRESS, 'info.madarij.center@gmail.com')]))
           .sign(pk, hashes.SHA256()))
    csr_pem = csr.public_bytes(serialization.Encoding.PEM).decode()
    st, d = call('POST', '/certificates', {'data': {'type': 'certificates', 'attributes': {
        'certificateType': 'DISTRIBUTION', 'csrContent': csr_pem}}})
    if st == 409 or (st != 201 and 'maximum' in errors_text(d).lower()):
        err('У Apple уже максимум сертификатов Distribution. Удалите старый в developer.apple.com → Certificates и запустите снова. ' + errors_text(d))
    if st != 201:
        err(f'Не удалось создать сертификат ({st}): ' + errors_text(d))
    cert_id = d['data']['id']
    cert_der = base64.b64decode(d['data']['attributes']['certificateContent'])
    open(os.path.join(OUT, 'cert_id'), 'w').write(cert_id)
    # p12 для связки ключей
    from cryptography.hazmat.primitives.serialization import pkcs12
    cert = x509.load_der_x509_certificate(cert_der)
    # связка ключей macOS понимает только старое шифрование p12 (SHA1 + 3DES)
    enc = (serialization.PrivateFormat.PKCS12.encryption_builder().kdf_rounds(50000)
           .key_cert_algorithm(pkcs12.PBES.PBESv1SHA1And3KeyTripleDESCBC).hmac_hash(hashes.SHA1()).build(b'temp-pass'))
    p12 = pkcs12.serialize_key_and_certificates(b'madarij', pk, cert, None, enc)
    open(os.path.join(OUT, 'dist.p12'), 'wb').write(p12)
    # 2. профиль App Store
    name = f"MADARIJ App Store {int(time.time())}"
    st, d = call('POST', '/profiles', {'data': {'type': 'profiles', 'attributes': {'name': name, 'profileType': 'IOS_APP_STORE'},
        'relationships': {'bundleId': {'data': {'type': 'bundleIds', 'id': b['id']}},
                          'certificates': {'data': [{'type': 'certificates', 'id': cert_id}]}}}})
    if st != 201:
        err(f'Не удалось создать профиль ({st}): ' + errors_text(d))
    open(os.path.join(OUT, 'profile_id'), 'w').write(d['data']['id'])
    open(os.path.join(OUT, 'profile.mobileprovision'), 'wb').write(base64.b64decode(d['data']['attributes']['profileContent']))
    open(os.path.join(OUT, 'profile_name'), 'w').write(name)
    open(os.path.join(OUT, 'profile_uuid'), 'w').write(d['data']['attributes']['uuid'])
    print('Сертификат и профиль готовы:', name)


def cleanup():
    for kind, f in (('profiles', 'profile_id'), ('certificates', 'cert_id')):
        p = os.path.join(OUT, f)
        if os.path.exists(p):
            st, d = call('DELETE', f'/{kind}/' + open(p).read().strip())
            print(kind, 'удалён' if st in (200, 204) else f'не удалён ({st})')


{'check': check, 'prepare': prepare, 'cleanup': cleanup}[sys.argv[1]]()
