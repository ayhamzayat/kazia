package com.kazia.app

import android.os.Bundle
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONArray
import org.json.JSONObject
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.Alignment
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign

private data class KaziaService(
    val id: String,
    val name: String,
    val provider: String,
    val category: String,
    val price: String,
    val description: String
)

private data class KaziaOrder(
    val id: String,
    val recipient: String,
    val amount: String,
    val sellPrice: String,
    val status: String,
    val serviceName: String
)

private class KaziaApiException(message: String, val statusCode: Int) : Exception(message)

private fun apiRequest(
    baseUrl: String,
    path: String,
    method: String = "GET",
    token: String? = null,
    body: JSONObject? = null
): String {
    val connection = (URL(baseUrl.trimEnd('/') + path).openConnection() as HttpURLConnection).apply {
        requestMethod = method
        connectTimeout = 15000
        readTimeout = 15000
        setRequestProperty("Accept", "application/json")
        if (body != null) {
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
        }
        if (!token.isNullOrBlank()) setRequestProperty("Authorization", "Bearer $token")
    }
    try {
        if (body != null) connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
        val status = connection.responseCode
        val stream = if (status in 200..299) connection.inputStream else connection.errorStream
        val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
        if (status !in 200..299) {
            val json = runCatching { JSONObject(text) }.getOrElse { JSONObject() }
            val message = json.optString("message").ifBlank { json.optString("error", "فشل الاتصال بالخادم") }
            throw KaziaApiException(message, status)
        }
        return text
    } finally {
        connection.disconnect()
    }
}

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { MaterialTheme { KaziaScreen() } }
    }
}

@Composable
private fun KaziaScreen() {
    val context = LocalContext.current
    val prefs = remember { context.getSharedPreferences("kazia_settings", 0) }
    var baseUrl by remember { mutableStateOf(prefs.getString("api_url", "") ?: "") }
    var phone by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    var registering by remember { mutableStateOf(false) }
    var otpCode by remember { mutableStateOf("") }
    var verificationToken by remember { mutableStateOf("") }
    var otpSent by remember { mutableStateOf(false) }
    var token by remember { mutableStateOf<String?>(null) }
    var accountName by remember { mutableStateOf("") }
    var balance by remember { mutableStateOf("—") }
    var currency by remember { mutableStateOf("SYP") }
    var services by remember { mutableStateOf<List<KaziaService>>(emptyList()) }
    var orders by remember { mutableStateOf<List<KaziaOrder>>(emptyList()) }
    var loading by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("أدخل عنوان خادم كازية ثم سجّل الدخول.") }
    var error by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    fun runTask(block: suspend () -> Unit) {
        scope.launch {
            loading = true
            error = false
            try { block() } catch (e: Exception) {
                error = true
                message = when (e) {
                    is KaziaApiException -> "خطأ ${e.statusCode}: ${e.message}"
                    else -> e.message ?: "تعذّر الاتصال بالخادم"
                }
            } finally { loading = false }
        }
    }

    fun loadAccount(authToken: String) {
        runTask {
            val profile = withContext(Dispatchers.IO) { JSONObject(apiRequest(baseUrl, "/api/v1/me", token = authToken)) }
            accountName = profile.optString("name", "مستخدم كازية")
            val wallet = profile.optJSONObject("wallet")
            balance = wallet?.optString("balance", "0") ?: "0"
            currency = wallet?.optString("currency", "SYP") ?: "SYP"
            val serviceArray = withContext(Dispatchers.IO) { apiRequest(baseUrl, "/api/v1/services").let { JSONArray(it) } }
            services = (0 until serviceArray.length()).map { index ->
                val item = serviceArray.getJSONObject(index)
                KaziaService(item.optString("id"), item.optString("name"), item.optString("provider"),
                    item.optString("category"), item.optString("price"), item.optString("description"))
            }
            val orderArray = withContext(Dispatchers.IO) { apiRequest(baseUrl, "/api/v1/orders", token = authToken).let { JSONArray(it) } }
            orders = (0 until orderArray.length()).map { index ->
                val item = orderArray.getJSONObject(index)
                KaziaOrder(item.optString("id"), item.optString("recipient"), item.optString("amount"),
                    item.optString("sellPrice"), item.optString("status"),
                    item.optJSONObject("service")?.optString("name").orEmpty())
            }
            token = authToken
            message = "تم الاتصال بحسابك بنجاح. تنفيذ الشحن المباشر غير مفعّل بعد."
        }
    }

    CompositionLocalProvider(androidx.compose.ui.platform.LocalLayoutDirection provides androidx.compose.ui.unit.LayoutDirection.Rtl) {
        Scaffold { padding ->
            LazyColumn(
                modifier = Modifier.fillMaxSize().padding(padding).padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                item {
                    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primary)) {
                        Column(Modifier.fillMaxWidth().padding(20.dp)) {
                            Text("كازية", style = MaterialTheme.typography.headlineLarge, fontWeight = FontWeight.Black, color = MaterialTheme.colorScheme.onPrimary)
                            Text("منصتك المستقلة للخدمات الرقمية", color = MaterialTheme.colorScheme.onPrimary)
                        }
                    }
                }
                item {
                    OutlinedTextField(
                        value = baseUrl, onValueChange = { baseUrl = it },
                        modifier = Modifier.fillMaxWidth(), label = { Text("رابط خادم API") },
                        placeholder = { Text("https://api.example.com") }, singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri)
                    )
                    Text("أدخل رابط HTTPS لخادم API. يمكن استخدام رابط المنفذ 8080 المنشور من Codespaces.",
                        style = MaterialTheme.typography.bodySmall)
                }
                if (token == null) {
                    item {
                        OutlinedTextField(value = phone, onValueChange = { phone = it.filter(Char::isDigit).take(10); otpCode = ""; verificationToken = ""; otpSent = false },
                            modifier = Modifier.fillMaxWidth(), label = { Text("رقم الهاتف") }, placeholder = { Text("09xxxxxxxx") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone), singleLine = true)
                        if (registering) OutlinedTextField(value = name, onValueChange = { name = it },
                            modifier = Modifier.fillMaxWidth(), label = { Text("الاسم") }, singleLine = true)
                        OutlinedTextField(value = password, onValueChange = { password = it },
                            modifier = Modifier.fillMaxWidth(), label = { Text("كلمة المرور") }, singleLine = true,
                            visualTransformation = PasswordVisualTransformation())
                        if (registering) {
                            Text("تأكيد ملكية رقم الهاتف", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            OutlinedButton(
                                onClick = {
                                    runTask {
                                        withContext(Dispatchers.IO) {
                                            apiRequest(baseUrl, "/api/v1/auth/otp/request", "POST",
                                                body = JSONObject().put("phone", phone))
                                        }
                                        otpSent = true
                                        verificationToken = ""
                                        message = "تم طلب رمز التحقق. إذا كانت خدمة الرسائل مهيأة سيصلك الرمز."
                                    }
                                },
                                modifier = Modifier.fillMaxWidth(),
                                enabled = !loading && baseUrl.startsWith("https://") && phone.length == 10
                            ) { Text(if (otpSent) "إعادة إرسال رمز التحقق" else "إرسال رمز التحقق SMS") }
                            if (otpSent) {
                                OutlinedTextField(
                                    value = otpCode,
                                    onValueChange = { otpCode = it.filter(Char::isDigit).take(10); verificationToken = "" },
                                    modifier = Modifier.fillMaxWidth(),
                                    label = { Text("رمز التحقق") },
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                    singleLine = true
                                )
                                OutlinedButton(
                                    onClick = {
                                        runTask {
                                            val verified = withContext(Dispatchers.IO) {
                                                JSONObject(apiRequest(baseUrl, "/api/v1/auth/otp/verify", "POST",
                                                    body = JSONObject().put("phone", phone).put("code", otpCode)))
                                            }
                                            verificationToken = verified.optString("verificationToken")
                                            if (verificationToken.isBlank()) throw Exception("لم يتم تأكيد رقم الهاتف.")
                                            message = "تم تأكيد رقم الهاتف. أكمل إنشاء الحساب."
                                        }
                                    },
                                    modifier = Modifier.fillMaxWidth(),
                                    enabled = !loading && otpCode.length in 4..10 && verificationToken.isBlank()
                                ) { Text("تأكيد الرمز") }
                                if (verificationToken.isNotBlank()) {
                                    Text("تم التحقق من رقم الهاتف بنجاح.", color = MaterialTheme.colorScheme.primary)
                                }
                            }
                        }
                        Button(
                            onClick = {
                                prefs.edit().putString("api_url", baseUrl.trimEnd('/')).apply()
                                runTask {
                                    val body = JSONObject().put("phone", phone).put("password", password)
                                    if (registering) { body.put("name", name); if (verificationToken.isNotBlank()) body.put("verificationToken", verificationToken) }
                                    val result = withContext(Dispatchers.IO) {
                                        JSONObject(apiRequest(baseUrl, if (registering) "/api/v1/auth/register" else "/api/v1/auth/login",
                                            "POST", body = body))
                                    }
                                    val authToken = result.getString("token")
                                    accountName = result.optJSONObject("user")?.optString("name").orEmpty()
                                    val profile = withContext(Dispatchers.IO) { JSONObject(apiRequest(baseUrl, "/api/v1/me", token = authToken)) }
                                    accountName = profile.optString("name", accountName)
                                    val wallet = profile.optJSONObject("wallet")
                                    balance = wallet?.optString("balance", "0") ?: "0"
                                    currency = wallet?.optString("currency", "SYP") ?: "SYP"
                                    val serviceArray = withContext(Dispatchers.IO) { JSONArray(apiRequest(baseUrl, "/api/v1/services")) }
                                    services = (0 until serviceArray.length()).map { i ->
                                        val item = serviceArray.getJSONObject(i)
                                        KaziaService(item.optString("id"), item.optString("name"), item.optString("provider"),
                                            item.optString("category"), item.optString("price"), item.optString("description"))
                                    }
                                    val orderArray = withContext(Dispatchers.IO) { JSONArray(apiRequest(baseUrl, "/api/v1/orders", token = authToken)) }
                                    orders = (0 until orderArray.length()).map { i ->
                                        val item = orderArray.getJSONObject(i)
                                        KaziaOrder(item.optString("id"), item.optString("recipient"), item.optString("amount"),
                                            item.optString("sellPrice"), item.optString("status"), item.optJSONObject("service")?.optString("name").orEmpty())
                                    }
                                    token = authToken
                                    message = "مرحباً $accountName. تم الاتصال بالخادم."
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                            enabled = !loading && baseUrl.startsWith("https://") && phone.length == 10 && password.length >= 8 && (!registering || name.length >= 2)
                        ) { Text(if (loading) "جارٍ الاتصال..." else if (registering) "إنشاء حساب" else "تسجيل الدخول") }
                        TextButton(onClick = { registering = !registering; otpCode = ""; verificationToken = ""; otpSent = false }) {
                            Text(if (registering) "لدي حساب بالفعل" else "إنشاء حساب زبون جديد")
                        }
                    }
                } else {
                    item {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Column {
                                Text("أهلاً $accountName", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                                Text("رصيد المحفظة: $balance $currency")
                            }
                            TextButton(onClick = { token = null; password = ""; message = "تم تسجيل الخروج." }) { Text("خروج") }
                        }
                        OutlinedButton(onClick = { token?.let { loadAccount(it) } }, enabled = !loading) { Text("تحديث البيانات") }
                    }
                    item { Text("الخدمات المتاحة", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold) }
                    if (services.isEmpty()) item { Text("لا توجد خدمات مفعّلة حالياً.") }
                    items(services) { service ->
                        Card {
                            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(service.name, fontWeight = FontWeight.Bold)
                                Text("${service.provider} · ${service.category}")
                                Text("${service.price} $currency")
                                if (service.description.isNotBlank()) Text(service.description)
                                Text("الشحن غير متاح حتى ربط مزوّد رسمي.", color = MaterialTheme.colorScheme.error,
                                    style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                    item { Text("آخر الطلبات", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold) }
                    if (orders.isEmpty()) item { Text("لا توجد طلبات حتى الآن.") }
                    items(orders) { order ->
                        Card {
                            Column(Modifier.fillMaxWidth().padding(12.dp)) {
                                Text(order.serviceName, fontWeight = FontWeight.Bold)
                                Text("المستلم: ${order.recipient} · القيمة: ${order.amount}")
                                Text("الحالة: ${order.status} · السعر: ${order.sellPrice} $currency")
                            }
                        }
                    }
                }
                item {
                    Text(message, color = if (error) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary,
                        textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                }
            }
        }
    }
}
