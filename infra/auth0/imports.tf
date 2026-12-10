# Auth0 CLI で作った既存のリソースを state に取り込む。取り込んだあとは何もしないが、state を失ったときに
# 取り込み直せるよう残しておく（README.md の「初回の取り込み」）。
# Client ID・接続の ID は公開してよい値（Client ID はログインの URL に出る）。

import {
  to = auth0_tenant.this
  id = "tenant"
}

import {
  to = auth0_prompt.this
  id = "prompt"
}

import {
  to = auth0_client.app
  id = "SPimmfZXIgNcWObjOPfaAIoCbAHR4YZC"
}

import {
  to = auth0_client_credentials.app
  id = "SPimmfZXIgNcWObjOPfaAIoCbAHR4YZC"
}

import {
  to = auth0_client.app_development
  id = "1940uOYMneECAUW330cshmufPqH0gVko"
}

import {
  to = auth0_client_credentials.app_development
  id = "1940uOYMneECAUW330cshmufPqH0gVko"
}

import {
  to = auth0_connection.database
  id = "con_w0aXqK93VfCCIesI"
}

import {
  to = auth0_connection_clients.database
  id = "con_w0aXqK93VfCCIesI"
}

import {
  to = auth0_connection.google
  id = "con_vbDQTtauB318cadi"
}

import {
  to = auth0_connection_clients.google
  id = "con_vbDQTtauB318cadi"
}

import {
  to = auth0_connection.email
  id = "con_E0b2jtZwxIXaFfrO"
}

import {
  to = auth0_connection_clients.email
  id = "con_E0b2jtZwxIXaFfrO"
}

import {
  to = auth0_email_template.verify_email
  id = "verify_email"
}

import {
  to = auth0_email_template.reset_email
  id = "reset_email"
}
