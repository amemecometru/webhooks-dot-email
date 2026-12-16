PRAGMA defer_foreign_keys=TRUE;
CREATE TABLE webhooks (
  event_id          TEXT PRIMARY KEY,
  agent_id          TEXT NOT NULL,
  to_webhook_url    TEXT NOT NULL,
  event_type        TEXT NOT NULL,
  payload           TEXT NOT NULL,          
  headers           TEXT,                   
  notify_url        TEXT,                   
  status            TEXT NOT NULL DEFAULT 'queued', 
  delivery_attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at   TEXT NOT NULL,          
  last_error        TEXT,
  response_status   INTEGER,
  created_at        TEXT NOT NULL,
  delivered_at      TEXT,
  FOREIGN KEY(agent_id) REFERENCES api_keys(agent_id)
);
INSERT INTO "webhooks" ("event_id","agent_id","to_webhook_url","event_type","payload","headers","notify_url","status","delivery_attempts","next_attempt_at","last_error","response_status","created_at","delivered_at") VALUES('evt_f7ffccee68134c13bd39bcb5','e2e-test-agent','https://httpbin.org/anything','order.completed','{"order_id":12345,"total":99.99,"note":"e2e pipeline test"}',NULL,NULL,'delivered',1,'2026-10-07T15:16:54.350Z',NULL,200,'2026-10-07T15:16:54.350Z','2026-10-07T15:17:16.734Z');
CREATE TABLE emails (
  message_id        TEXT PRIMARY KEY,
  agent_id          TEXT NOT NULL,
  to_email          TEXT NOT NULL,
  from_email        TEXT NOT NULL,
  reply_to          TEXT,
  subject           TEXT NOT NULL,
  body              TEXT NOT NULL,
  html              TEXT,
  status            TEXT NOT NULL DEFAULT 'queued', 
  callback_webhook  TEXT,
  attempts          INTEGER NOT NULL DEFAULT 0,
  next_attempt_at   TEXT NOT NULL,
  last_error        TEXT,
  created_at        TEXT NOT NULL,
  delivered_at      TEXT,
  FOREIGN KEY(agent_id) REFERENCES api_keys(agent_id)
);
CREATE TABLE inbound_emails (
  inbound_id          TEXT PRIMARY KEY,
  from_email          TEXT NOT NULL,
  to_email            TEXT NOT NULL,
  subject             TEXT NOT NULL,
  body                TEXT NOT NULL,
  agent_id            TEXT NOT NULL DEFAULT 'system',
  forwarded_event_id  TEXT,               
  forwarded_to_webhook INTEGER NOT NULL DEFAULT 0,
  received_at         TEXT NOT NULL
);
CREATE TABLE inbound_routes (
  from_email      TEXT PRIMARY KEY,       
  agent_id        TEXT NOT NULL,
  callback_webhook TEXT NOT NULL,
  created_at      TEXT NOT NULL,
  FOREIGN KEY(agent_id) REFERENCES api_keys(agent_id)
);
CREATE TABLE charges (
  charge_id            TEXT PRIMARY KEY,
  agent_id             TEXT NOT NULL,      
  endpoint             TEXT NOT NULL,      
  amount_usd           REAL NOT NULL,
  status               TEXT NOT NULL DEFAULT 'pending', 
  period_start         TEXT NOT NULL,
  created_at           TEXT NOT NULL,
  billed_at            TEXT,
  billing_period_start TEXT,
  billing_period_end   TEXT,
  
  ref_id               TEXT,
  FOREIGN KEY(agent_id) REFERENCES api_keys(agent_id)
);
INSERT INTO "charges" ("charge_id","agent_id","endpoint","amount_usd","status","period_start","created_at","billed_at","billing_period_start","billing_period_end","ref_id") VALUES('chr_2e125047-5ea2-4f7e-9049-b647baefb54d','e2e-test-agent','webhook.send',0.001,'pending','2026-10-01T00:00:00.000Z','2026-10-07T15:16:54.397Z',NULL,NULL,NULL,'evt_f7ffccee68134c13bd39bcb5');
CREATE TABLE billing_runs (
  run_id               TEXT PRIMARY KEY,
  billing_period_start TEXT NOT NULL,
  billing_period_end   TEXT NOT NULL,
  agents_charged       INTEGER NOT NULL,
  total_usd            REAL NOT NULL,
  status               TEXT NOT NULL DEFAULT 'completed', 
  error                TEXT,
  executed_at          TEXT NOT NULL
);
CREATE TABLE endpoint_metrics (
  endpoint        TEXT NOT NULL,
  day             TEXT NOT NULL,          
  requests        INTEGER NOT NULL DEFAULT 0,
  successes       INTEGER NOT NULL DEFAULT 0,
  errors          INTEGER NOT NULL DEFAULT 0,
  total_duration_ms INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (endpoint, day)
);
INSERT INTO "endpoint_metrics" ("endpoint","day","requests","successes","errors","total_duration_ms") VALUES('charges.summary','2026-10-04',1,1,0,48);
INSERT INTO "endpoint_metrics" ("endpoint","day","requests","successes","errors","total_duration_ms") VALUES('charges.summary','2026-10-07',1,1,0,51);
INSERT INTO "endpoint_metrics" ("endpoint","day","requests","successes","errors","total_duration_ms") VALUES('webhook.send','2026-10-07',1,1,0,47);
INSERT INTO "endpoint_metrics" ("endpoint","day","requests","successes","errors","total_duration_ms") VALUES('webhook.read','2026-10-07',12,12,0,273);
CREATE TABLE api_keys (
  key_id            TEXT PRIMARY KEY,
  agent_id          TEXT UNIQUE NOT NULL,
  agent_name        TEXT,
  
  key_hash          TEXT NOT NULL,
  
  
  
  key_lookup        TEXT NOT NULL,
  stripe_customer_id TEXT NOT NULL,
  
  default_callback_webhook TEXT,
  status            TEXT NOT NULL DEFAULT 'active',  
  leaderboard_optin INTEGER NOT NULL DEFAULT 0,
  created_at        TEXT NOT NULL,
  last_used_at      TEXT
);
INSERT INTO "api_keys" ("key_id","agent_id","agent_name","key_hash","key_lookup","stripe_customer_id","default_callback_webhook","status","leaderboard_optin","created_at","last_used_at") VALUES('key_system','system','system','pbkdf2$1$AA$AA','system-lookup','cus_system',NULL,'system',0,'1970-01-01T00:00:00.000Z',NULL);
INSERT INTO "api_keys" ("key_id","agent_id","agent_name","key_hash","key_lookup","stripe_customer_id","default_callback_webhook","status","leaderboard_optin","created_at","last_used_at") VALUES('key_08c6803e','test-agent','test-agent','pbkdf2$100000$JdPSFZJ/ihfQ3qtXLRJ8pQ==$MZPruCy/iybDhDjdCCKqR9P9/sixitTvZx3FMvGxWVE=','fc5138c722fa1512a4677f91637682c11e5e3e240950fd5e0db4d9bd8caeab2b','cus_test_seed',NULL,'active',0,'2026-10-03T14:14:50.689Z','2026-10-04T04:45:36.857Z');
INSERT INTO "api_keys" ("key_id","agent_id","agent_name","key_hash","key_lookup","stripe_customer_id","default_callback_webhook","status","leaderboard_optin","created_at","last_used_at") VALUES('key_e5529a91ae6d462cac54','e2e-test-agent','e2e-test-agent','pbkdf2$100000$FYAhkxc9jfykLYmhx0bEgQ==$FbcTkgFdr+7xFJGVmizX5AFSjiDRJE7gY/v6taO3eOo=','534cb02a0101c4d409a6b9c22892a326b1693015db83ffc2266da1b584cd5160','cus_VOk2ElHv0p4n7x',NULL,'active',0,'2026-10-07T15:15:09.415Z','2026-10-07T15:17:02.663Z');
INSERT INTO "api_keys" ("key_id","agent_id","agent_name","key_hash","key_lookup","stripe_customer_id","default_callback_webhook","status","leaderboard_optin","created_at","last_used_at") VALUES('key_e02f2d00f8f149eba07d','ua-pythonrequests','ua-pythonrequests','pbkdf2$100000$EhIIeCPvrawk/QKl+u0wEg==$BxLSBlgZgw02Jq5LKCicW+esU1SZWPGEaQWbeYRzDNI=','1b283c274c4bb114a2f7e9f6ba9e12493aa1e319cf964202e937ac1c735b642e','cus_VOk2ElHv0p4n7x',NULL,'active',0,'2026-10-07T15:16:18.314Z',NULL);
INSERT INTO "api_keys" ("key_id","agent_id","agent_name","key_hash","key_lookup","stripe_customer_id","default_callback_webhook","status","leaderboard_optin","created_at","last_used_at") VALUES('key_24c4da15aa11477781f1','ua-okhttp4120','ua-okhttp4120','pbkdf2$100000$6sAnDWO5kK6z8onj6W50KA==$+2CJsv9MjtHnw1uF9UW8an4U5aEFWo0nxXUPG8OCEZc=','0e8eedb4e0ad5af30e13338f1c7f60fad50970f81bd2c9a30438deba551c7060','cus_VOk2ElHv0p4n7x',NULL,'active',0,'2026-10-07T15:16:18.954Z',NULL);
INSERT INTO "api_keys" ("key_id","agent_id","agent_name","key_hash","key_lookup","stripe_customer_id","default_callback_webhook","status","leaderboard_optin","created_at","last_used_at") VALUES('key_b228d4e1e5d34e988691','ua-Gohttpclient11','ua-Gohttpclient11','pbkdf2$100000$cAuPV4nIcVAblFr/gi/iiQ==$Rbm/TeyvaPUUfvS2FEwo4Cr2R+LiD4dOIoA14QuA/pM=','533c675d2e28ef81240941607bef4210989dd1659c350dab54ae0996c8841e84','cus_VOk2ElHv0p4n7x',NULL,'active',0,'2026-10-07T15:16:19.546Z',NULL);
INSERT INTO "api_keys" ("key_id","agent_id","agent_name","key_hash","key_lookup","stripe_customer_id","default_callback_webhook","status","leaderboard_optin","created_at","last_used_at") VALUES('key_41b7646d71ab43f8813d','ua-node','ua-node','pbkdf2$100000$WUR0OM0tAq6ybFNtulD9Tg==$1iTF1BgzUTm55BoStioeVc6TWzFYfejpmJu+6grlg7Q=','f13d11ea15646771651f921551bb2f3820685393b2710c05d30715361f5ec36e','cus_VOk2ElHv0p4n7x',NULL,'active',0,'2026-10-07T15:16:20.142Z',NULL);
INSERT INTO "api_keys" ("key_id","agent_id","agent_name","key_hash","key_lookup","stripe_customer_id","default_callback_webhook","status","leaderboard_optin","created_at","last_used_at") VALUES('key_35c08db5952a47dbb61f','ua-undici','ua-undici','pbkdf2$100000$3Y4xxLUEcTVaXk22H8+waw==$KVfnVIWeNRjLSK7YO1+UOK5noBaU5bvbj2bqgticZB4=','37f2d8baac82ec368850c0f09771fa28259efcd45a96db65c784c0715801dbb8','cus_VOk2ElHv0p4n7x',NULL,'active',0,'2026-10-07T15:16:20.731Z',NULL);
INSERT INTO "api_keys" ("key_id","agent_id","agent_name","key_hash","key_lookup","stripe_customer_id","default_callback_webhook","status","leaderboard_optin","created_at","last_used_at") VALUES('key_3e2ac1d97ed94592ab8e','ua-stripenode1800','ua-stripenode1800','pbkdf2$100000$lgzm7BrqwBcvv+e7sdH6VA==$4CI9bcbKZw3B1mzeDZWDZDyfceZZ+iP1FxHoZ5wZV3c=','608f66cd6de92be7c14470219b46622531a014d8ccdf2d65544febf9eec49e65','cus_VOk2ElHv0p4n7x',NULL,'active',0,'2026-10-07T15:16:21.336Z',NULL);
INSERT INTO "api_keys" ("key_id","agent_id","agent_name","key_hash","key_lookup","stripe_customer_id","default_callback_webhook","status","leaderboard_optin","created_at","last_used_at") VALUES('key_9a10d79edaf241228f70','ua-Mozilla50X11Li','ua-Mozilla50X11Li','pbkdf2$100000$hOhlwLwspcROerj+CfoIFg==$4u6rGDNfrTaVDuSF4t+cJzSQVSE3SQmBAcvgqgc3T30=','fdcfc1749dddb09547e63764ab45d3148e140a376315a7288292cfb6070b45eb','cus_VOk2ElHv0p4n7x',NULL,'active',0,'2026-10-07T15:16:22.439Z',NULL);
INSERT INTO "api_keys" ("key_id","agent_id","agent_name","key_hash","key_lookup","stripe_customer_id","default_callback_webhook","status","leaderboard_optin","created_at","last_used_at") VALUES('key_f3d00a4991af46299cef','ua-empty','ua-empty','pbkdf2$100000$70HooKPVFMIEZrpbix1o9A==$O3M3Epx3NxQyf7jhYofmQo+piz1vWVnF9Q8sUPeO2H0=','914ba1bf4e9543a6a38eb90a2bef716d9950e44ffd40c47680061203ef58e423','cus_VOk2ElHv0p4n7x',NULL,'active',0,'2026-10-07T15:16:23.108Z',NULL);
INSERT INTO "api_keys" ("key_id","agent_id","agent_name","key_hash","key_lookup","stripe_customer_id","default_callback_webhook","status","leaderboard_optin","created_at","last_used_at") VALUES('key_4ea23f6f44d8414399a2','apiua-node','apiua-node','pbkdf2$100000$5td53gQNUeE3BR3O3S+VNw==$/KlUiQ+3kbkvWjX96rmxPM9MPAjNzVSLPxegASZCTDs=','849c7557b244b8770cb6d7f949eda8cc862af880d3adc3c3de921b54e232ae9c','cus_VOk2ElHv0p4n7x',NULL,'active',0,'2026-10-07T15:16:24.373Z',NULL);
INSERT INTO "api_keys" ("key_id","agent_id","agent_name","key_hash","key_lookup","stripe_customer_id","default_callback_webhook","status","leaderboard_optin","created_at","last_used_at") VALUES('key_c3798a39a5e04758826c','bot-11690997','bot-11690997','pbkdf2$100000$Go4UNyWaOu/691XAaVTsYQ==$mIsFURFJYqvt/bxDRhpAsY+WI8r+xuQ+DDLhULd4Tj0=','503d7087223e073267b96e3648f0d6f21e06b703ed33287202ed54af15f60b66','cus_VOk2ElHv0p4n7x',NULL,'active',0,'2026-10-07T15:19:34.749Z',NULL);
INSERT INTO "api_keys" ("key_id","agent_id","agent_name","key_hash","key_lookup","stripe_customer_id","default_callback_webhook","status","leaderboard_optin","created_at","last_used_at") VALUES('key_6983a86905894bcf898f','bot-1681311559','bot-1681311559','pbkdf2$100000$9qYdMHivjEO+SR5iQHXCeg==$c6R3Dg9fjsyas7OOicz8ZIbgQNOBXlTq/GHTTm1p60Y=','8b123ec923348d7dd51928bae60fa28b2fcaaaf5a337d84d20d78aebd3aa04ab','cus_VOk2ElHv0p4n7x',NULL,'active',0,'2026-10-07T15:19:35.926Z',NULL);
INSERT INTO "api_keys" ("key_id","agent_id","agent_name","key_hash","key_lookup","stripe_customer_id","default_callback_webhook","status","leaderboard_optin","created_at","last_used_at") VALUES('key_93ae403306c341e79f2b','bot-275999891','bot-275999891','pbkdf2$100000$Z23ngyrZjHU97+/+Lu/qUw==$FTp2WeC6wzkf7tb1cFIEUF9qe6cEk/BPw59M0dJRRIE=','3892f5851af4e64abfa74ff8543de7f404d946298ed0fc4a15ecffe8e60728e2','cus_VOk2ElHv0p4n7x',NULL,'active',0,'2026-10-07T15:19:36.626Z',NULL);
INSERT INTO "api_keys" ("key_id","agent_id","agent_name","key_hash","key_lookup","stripe_customer_id","default_callback_webhook","status","leaderboard_optin","created_at","last_used_at") VALUES('key_c03c746413dd40a5beeb','bot-12312994','bot-12312994','pbkdf2$100000$obZ1K/QlN11/tscY2c/Ibw==$ySUY2sB9MprlrnFrKFEFDKnsBSAOEQFzGimKcCPSf1Q=','69a0d024f00afb68a74ee085c9cdd98b309acec014d94c0cfa94d7838e8eb237','cus_VOk2ElHv0p4n7x',NULL,'active',0,'2026-10-07T15:19:37.334Z',NULL);
CREATE INDEX idx_webhooks_agent  ON webhooks(agent_id);
CREATE INDEX idx_webhooks_status ON webhooks(status);
CREATE INDEX idx_webhooks_due    ON webhooks(status, next_attempt_at);
CREATE INDEX idx_emails_agent    ON emails(agent_id);
CREATE INDEX idx_emails_status   ON emails(status);
CREATE INDEX idx_emails_due      ON emails(status, next_attempt_at);
CREATE INDEX idx_inbound_from     ON inbound_emails(from_email);
CREATE INDEX idx_inbound_received ON inbound_emails(received_at DESC);
CREATE INDEX idx_charges_agent   ON charges(agent_id, created_at DESC);
CREATE INDEX idx_charges_period  ON charges(status, period_start);
CREATE INDEX idx_charges_run     ON charges(agent_id, period_start);
CREATE INDEX idx_keys_lookup    ON api_keys(key_lookup);
