package com.kazia.app

import android.content.Intent
import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.telecom.TelecomManager
import android.telephony.SubscriptionManager
import android.telephony.TelephonyManager
import android.os.Bundle
import android.os.Build
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kazia.app.core.PhoneNumberValidator

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                MaterialTheme { Surface(Modifier.fillMaxSize()) { UnitsScreen() } }
            }
        }
    }
}

private data class Denomination(val category: Double, val price: Double)
private data class Sale(val company: String, val phone: String, val category: Double, val price: Double, val time: String)

private fun detectSyrianCarrier(phone: String): String? {
    val digits = phone.filter { it in '0'..'9' }
    if (digits.length != 10 || !digits.startsWith("09")) return null
    return when (digits.take(3)) {
        "090", "093", "098", "099" -> "سيرياتيل"
        "094", "095", "096" -> "MTN"
        else -> null
    }
}

private fun findPhoneAccountForCarrier(context: Context, carrier: String): android.telecom.PhoneAccountHandle? {
    val subscriptions = SubscriptionManager.from(context).activeSubscriptionInfoList.orEmpty()
    val telecom = context.getSystemService(Context.TELECOM_SERVICE) as TelecomManager
    val telephony = context.getSystemService(Context.TELEPHONY_SERVICE) as TelephonyManager
    val accounts = telecom.callCapablePhoneAccounts

    val matchingSubscription = subscriptions.firstOrNull { info ->
        val perSim = telephony.createForSubscriptionId(info.subscriptionId)
        val operatorCode = perSim.simOperator.orEmpty()
        val names = "${info.carrierName} ${info.displayName} ${perSim.simOperatorName}".lowercase()
        if (carrier == "سيرياتيل") {
            (operatorCode.startsWith("417") && operatorCode.endsWith("01")) ||
                names.contains("syriatel") || names.contains("سيرياتيل")
        } else {
            (operatorCode.startsWith("417") && operatorCode.endsWith("02")) ||
                names.contains("mtn")
        }
    } ?: return null

    return accounts.firstOrNull { account ->
        val accountSubscriptionId = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            TelephonyManager.getSubscriptionId(account)
        } else {
            account.id.toIntOrNull()
        }
        accountSubscriptionId == matchingSubscription.subscriptionId
    }
}

private val syr = listOf(
    5 to 3.84, 10 to 5.67, 15 to 9.61, 25 to 20.19, 30 to 25.96, 35 to 30.76,
    50 to 40.38, 55 to 45.19, 60 to 48.07, 65 to 52.88, 70 to 62.50, 80 to 68.26,
    85 to 72.11, 95 to 77.88, 100 to 81.73, 120 to 100.96, 140 to 115.38,
    160 to 130.76, 175 to 144.23, 190 to 160.57, 200 to 163.46, 210 to 173.07,
    220 to 183.65, 230 to 192.30, 250 to 211.53, 290 to 240.38, 350 to 288.46,
    380 to 317.30, 450 to 370.19, 520 to 432.69, 580 to 480.76, 700 to 576.92,
    850 to 721.15, 950 to 769.23, 1150 to 951.92, 1250 to 1057.69,
    2300 to 1923.07, 2550 to 2115.38, 2900 to 2403.84
).map { Denomination(it.second, it.first.toDouble()) }

private val mtn = listOf(
    15 to 12.0, 25 to 20.0, 30 to 25.0, 35 to 30.0, 45 to 35.0, 50 to 40.0,
    60 to 50.0, 75 to 60.0, 100 to 85.0, 110 to 90.0, 120 to 100.0,
    180 to 150.0, 190 to 160.0, 200 to 170.0, 220 to 180.0, 230 to 190.0,
    265 to 220.0, 275 to 230.0, 300 to 250.0, 325 to 270.0, 340 to 280.0,
    360 to 300.0, 385 to 320.0, 395 to 330.0, 410 to 340.0, 420 to 350.0,
    430 to 360.0, 450 to 370.0, 480 to 400.0, 530 to 440.0, 540 to 450.0,
    580 to 460.0, 600 to 500.0, 640 to 530.0, 660 to 550.0, 700 to 580.0,
    720 to 600.0, 780 to 650.0, 850 to 700.0, 900 to 750.0, 960 to 800.0,
    1200 to 1000.0
).map { Denomination(it.second, it.first.toDouble()) }

@Composable
private fun UnitsScreen() {
    val context = LocalContext.current
    var giftMode by remember { mutableStateOf(false) }
    var phone by remember { mutableStateOf("") }
    var pin by remember { mutableStateOf("") }
    var chosen by remember { mutableStateOf<Denomination?>(null) }
    var confirm by remember { mutableStateOf(false) }
    var info by remember { mutableStateOf<String?>(null) }
    val history = remember { mutableStateListOf<Sale>() }
    val detectedCompany = detectSyrianCarrier(phone)
    val company = detectedCompany ?: ""
    val options = if (company == "سيرياتيل") syr else mtn
    val valid = PhoneNumberValidator.isValidSyrianMobile(phone) && detectedCompany != null
    val fmt: (Double) -> String = { String.format(java.util.Locale.US, "%,.2f", it) }
    var pendingDial by remember { mutableStateOf<Pair<String, String>?>(null) }
    var permissionResult by remember { mutableStateOf<Map<String, Boolean>?>(null) }
    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        permissionResult = grants
    }

    fun openOnCarrier(code: String, targetCarrier: String): Boolean {
        val hasReadState = ContextCompat.checkSelfPermission(context, Manifest.permission.READ_PHONE_STATE) == PackageManager.PERMISSION_GRANTED
        val hasCall = ContextCompat.checkSelfPermission(context, Manifest.permission.CALL_PHONE) == PackageManager.PERMISSION_GRANTED
        if (!hasReadState || !hasCall) {
            pendingDial = code to targetCarrier
            permissionLauncher.launch(arrayOf(Manifest.permission.READ_PHONE_STATE, Manifest.permission.CALL_PHONE))
            return false
        }
        return try {
            val phoneAccount = findPhoneAccountForCarrier(context, targetCarrier)
            if (phoneAccount == null) {
                info = "لم أجد شريحة فعّالة تابعة لـ $targetCarrier. تأكد أن الشريحتين مفعّلتان وأن اسم الشبكة ظاهر في إعدادات الهاتف."
                false
            } else {
                val dialUri = Uri.parse("tel:" + Uri.encode(code, "*"))
                val intent = Intent(Intent.ACTION_CALL, dialUri).apply {
                    putExtra(TelecomManager.EXTRA_PHONE_ACCOUNT_HANDLE, phoneAccount)
                }
                context.startActivity(intent)
                info = "تم توجيه الطلب إلى شريحة $targetCarrier تلقائياً. راجع شاشة الشركة وأكّد العملية بنفسك."
                true
            }
        } catch (e: SecurityException) {
            info = "لم يسمح أندرويد باستخدام الشريحة: تحقق من أذونات الاتصال."
            false
        } catch (e: Exception) {
            info = "تعذّر فتح خدمة الشبكة: ${e.message ?: "غير معروف"}"
            false
        }
    }

    LaunchedEffect(permissionResult) {
        val grants = permissionResult
        val pending = pendingDial
        if (grants != null && pending != null) {
            permissionResult = null
            pendingDial = null
            if (grants[Manifest.permission.READ_PHONE_STATE] == true &&
                grants[Manifest.permission.CALL_PHONE] == true
            ) {
                openOnCarrier(pending.first, pending.second)
            } else {
                info = "يلزم السماح بأذونات حالة الشرائح والاتصال حتى يختار التطبيق الشريحة المناسبة."
            }
        }
    }

    Scaffold { inset ->
        LazyColumn(
            Modifier.fillMaxSize().padding(inset),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            item {
                Card(
                    Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(26.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primary)
                ) {
                    Column(Modifier.padding(22.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        Text("كازية", fontSize = 34.sp, fontWeight = FontWeight.Black, color = MaterialTheme.colorScheme.onPrimary)
                        Text("منصة بيع وحدات سيرياتيل وMTN", color = MaterialTheme.colorScheme.onPrimary)
                        Text("اختيار الفئة وتنفيذ الشحن بخطوات واضحة", color = MaterialTheme.colorScheme.onPrimary.copy(alpha = .8f))
                    }
                }
            }
            item {
                Card(shape = RoundedCornerShape(24.dp), elevation = CardDefaults.cardElevation(2.dp)) {
                    Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(13.dp)) {
                        Text("الشبكة", fontWeight = FontWeight.Bold, fontSize = 19.sp)
                        Text(
                            when {
                                phone.length < 3 -> "أدخل رقم المستلم وسيحدد التطبيق الشبكة تلقائياً"
                                detectedCompany != null -> "الشبكة المكتشفة: $detectedCompany"
                                else -> "بادئة الرقم غير معروفة أو غير مدعومة حالياً"
                            },
                            color = if (detectedCompany != null) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Text("نوع العملية", fontWeight = FontWeight.Bold)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            FilterChip(selected = !giftMode, onClick = { giftMode = false }, label = { Text("شحن من خط الكازية") })
                            FilterChip(selected = giftMode, onClick = { giftMode = true; chosen = null }, label = { Text("إهداء رصيد من خط عادي") })
                        }
                        HorizontalDivider()
                        Text(if (giftMode) "رقم المستلم" else "رقم الزبون", fontWeight = FontWeight.Bold)
                        OutlinedTextField(
                            value = phone,
                            onValueChange = { phone = it.filter(Char::isDigit).take(10) },
                            modifier = Modifier.fillMaxWidth(),
                            label = { Text(if (giftMode) "رقم الخط الذي تريد إهداءه" else "رقم الموبايل") },
                            placeholder = { Text("09xxxxxxxx") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                            supportingText = { if (phone.isNotEmpty() && !valid) Text("تأكد من الرقم: 10 أرقام ويبدأ بـ 09") }
                        )
                        if (!giftMode) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("فئات الوحدات", fontWeight = FontWeight.Bold, fontSize = 19.sp)
                                Text("${options.size} فئة", color = MaterialTheme.colorScheme.primary)
                            }
                            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                items(options) { d ->
                                    FilterChip(
                                        selected = chosen == d,
                                        onClick = { chosen = d },
                                        label = {
                                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                                Text("${fmt(d.price)} ل.س", fontWeight = FontWeight.Bold)
                                                Text("${d.category} وحدة", style = MaterialTheme.typography.labelSmall)
                                            }
                                        }
                                    )
                                }
                            }
                            chosen?.let { d ->
                                Card(shape = RoundedCornerShape(18.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer)) {
                                    Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                                        PriceLine("فئة الوحدات", fmt(d.category))
                                        PriceLine("السعر", fmt(d.price), true)
                                    }
                                }
                            } ?: Text("اختر فئة الوحدات من القائمة", color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Button(
                                onClick = { confirm = true },
                                modifier = Modifier.fillMaxWidth().height(54.dp),
                                enabled = valid && chosen != null,
                                shape = RoundedCornerShape(16.dp)
                            ) { Text("متابعة لتنفيذ الشحن", fontWeight = FontWeight.Bold, fontSize = 16.sp) }
                            Text("سيتم فتح شاشة الاتصال بالكود لتراجعه وتضغط اتصال بنفسك.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        } else {
                            Text("سيختار التطبيق شريحة $company تلقائياً حسب رقم المستلم. لا تحتاج إلى PIN موزّع.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Button(
                                onClick = {
                                    val giftCode = if (company == "سيرياتيل") "*1233#" else "*181#"
                                    openOnCarrier(giftCode, company)
                                },
                                modifier = Modifier.fillMaxWidth().height(54.dp),
                                enabled = valid,
                                shape = RoundedCornerShape(16.dp)
                            ) { Text("فتح خدمة إهداء الرصيد", fontWeight = FontWeight.Bold, fontSize = 16.sp) }
                            Text(if (company == "سيرياتيل") "رمز الإهداء: *1233#" else "رمز الإهداء: *181#", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
            item {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("سجل العمليات", fontWeight = FontWeight.Bold, fontSize = 20.sp)
                    Text("${history.size} عملية", color = MaterialTheme.colorScheme.primary)
                }
            }
            if (history.isEmpty()) {
                item { Card { Text("لا توجد عمليات مسجلة بعد", Modifier.fillMaxWidth().padding(22.dp), textAlign = TextAlign.Center) } }
            } else {
                items(history) { sale ->
                    Card(shape = RoundedCornerShape(18.dp)) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                            Text(sale.company, fontWeight = FontWeight.Bold)
                            Text("الرقم: ${sale.phone}")
                            Text("الفئة: ${fmt(sale.category)}  •  السعر: ${fmt(sale.price)}")
                            Text(sale.time, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
        }
    }

    if (confirm && !giftMode) {
        AlertDialog(
            onDismissRequest = { confirm = false; pin = "" },
            title = { Text("تأكيد الشحن") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(9.dp)) {
                    PriceLine("الشركة", company)
                    PriceLine("رقم الزبون", phone)
                    PriceLine("الفئة", chosen?.let { fmt(it.category) } ?: "-")
                    PriceLine("السعر", chosen?.let { fmt(it.price) } ?: "-")
                    Text("أدخل رمز الموزّع لهذه العملية فقط. لن يتم حفظه.")
                    OutlinedTextField(
                        value = pin,
                        onValueChange = { pin = it.filter(Char::isDigit).take(16) },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("PIN الموزّع") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword)
                    )
                }
            },
            confirmButton = {
                Button(enabled = pin.isNotBlank() && chosen != null && company.isNotBlank(), onClick = {
                    val d = chosen ?: return@Button
                    val code = if (company == "سيرياتيل") {
                        "*150*1*$pin*1*${fmt(d.category)}*$phone*$phone#"
                    } else {
                        "*150*$pin*$phone*${fmt(d.category)}#"
                    }
                    if (openOnCarrier(code, company)) {
                        val stamp = java.text.SimpleDateFormat("yyyy/MM/dd - HH:mm", java.util.Locale("ar")).format(java.util.Date())
                        history.add(0, Sale(company, phone, d.category, d.price, stamp))
                    }
                    confirm = false
                    pin = ""
                }) { Text("فتح كود الشحن") }
            },
            dismissButton = { TextButton(onClick = { confirm = false; pin = "" }) { Text("إلغاء") } }
        )
    }

    info?.let { message ->
        AlertDialog(
            onDismissRequest = { info = null },
            title = { Text("تنبيه") },
            text = { Text(message) },
            confirmButton = { TextButton(onClick = { info = null }) { Text("حسناً") } }
        )
    }
}

@Composable
private fun PriceLine(label: String, value: String, strong: Boolean = false) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text(label, fontWeight = if (strong) FontWeight.Bold else FontWeight.Normal)
        Text(value, fontWeight = if (strong) FontWeight.Bold else FontWeight.Medium)
    }
}
