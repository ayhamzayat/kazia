package com.kazia.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.runtime.CompositionLocalProvider
import com.kazia.app.core.CommissionCalculator
import com.kazia.app.core.PhoneNumberValidator

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                MaterialTheme {
                    Surface(
                        modifier = Modifier.fillMaxSize(),
                        color = MaterialTheme.colorScheme.background
                    ) {
                        UnitsScreen()
                    }
                }
            }
        }
    }
}

private data class UnitSale(
    val company: String,
    val phone: String,
    val amount: Long,
    val commission: Long,
    val time: String
)

@Composable
private fun UnitsScreen() {
    var company by remember { mutableStateOf("سيرياتيل") }
    var phone by remember { mutableStateOf("") }
    var amountText by remember { mutableStateOf("") }
    var showConfirmation by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }
    val sales = remember { mutableStateListOf<UnitSale>() }

    val amount = amountText.toLongOrNull() ?: 0L
    val commission = if (amount > 0) CommissionCalculator.calculate(amount, 2.0) else 0L
    val phoneValid = PhoneNumberValidator.isValidSyrianMobile(phone)
    val amountValid = amount > 0
    val moneyFormat: (Long) -> String = { it.toString().reversed().chunked(3).joinToString(",").reversed() }

    Scaffold { padding ->
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding).padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item {
                Column(
                    modifier = Modifier.fillMaxWidth().padding(top = 22.dp, bottom = 4.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text("كازية", fontSize = 30.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                    Text("بيع وحدات سيرياتيل وMTN فقط", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            item {
                Card(shape = RoundedCornerShape(18.dp)) {
                    Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text("بيع وحدات", fontSize = 21.sp, fontWeight = FontWeight.Bold)
                        Text("اختر الشركة", fontWeight = FontWeight.SemiBold)
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            FilterChip(
                                selected = company == "سيرياتيل",
                                onClick = { company = "سيرياتيل" },
                                label = { Text("سيرياتيل") }
                            )
                            FilterChip(
                                selected = company == "MTN",
                                onClick = { company = "MTN" },
                                label = { Text("MTN") }
                            )
                        }
                        OutlinedTextField(
                            value = phone,
                            onValueChange = { phone = it.filter(Char::isDigit).take(10) },
                            modifier = Modifier.fillMaxWidth(),
                            label = { Text("رقم الموبايل") },
                            placeholder = { Text("09xxxxxxxx") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                            supportingText = {
                                if (phone.isNotEmpty() && !phoneValid) Text("أدخل رقم صحيح يبدأ بـ 09 ويتكون من 10 أرقام")
                            }
                        )
                        OutlinedTextField(
                            value = amountText,
                            onValueChange = { amountText = it.filter(Char::isDigit).take(12) },
                            modifier = Modifier.fillMaxWidth(),
                            label = { Text("مبلغ الوحدات بالليرة السورية") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number)
                        )
                        HorizontalDivider()
                        SummaryLine("الشركة", company)
                        SummaryLine("المبلغ", "${moneyFormat(amount)} ل.س")
                        SummaryLine("العمولة (2%)", "${moneyFormat(commission)} ل.س")
                        SummaryLine("الإجمالي", "${moneyFormat(amount + commission)} ل.س", emphasized = true)
                        Button(
                            onClick = { showConfirmation = true },
                            modifier = Modifier.fillMaxWidth(),
                            enabled = phoneValid && amountValid
                        ) {
                            Text("متابعة وتأكيد البيع")
                        }
                        Text(
                            "الوضع التجريبي: لن يتم إرسال شحن حقيقي أو تنفيذ USSD.",
                            color = MaterialTheme.colorScheme.tertiary,
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                }
            }
            item {
                Text("سجل مبيعات الوحدات", fontSize = 20.sp, fontWeight = FontWeight.Bold)
                Text("عدد العمليات: ${sales.size}", color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (sales.isEmpty()) {
                item {
                    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow)) {
                        Text("ما في عمليات مسجلة لحد الآن", modifier = Modifier.fillMaxWidth().padding(20.dp), textAlign = TextAlign.Center)
                    }
                }
            } else {
                items(sales.asReversed()) { sale ->
                    Card {
                        Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(sale.company, fontWeight = FontWeight.Bold)
                                Text("تجريبية", color = MaterialTheme.colorScheme.tertiary)
                            }
                            Text("الرقم: ${sale.phone}")
                            Text("المبلغ: ${moneyFormat(sale.amount)} ل.س")
                            Text("العمولة: ${moneyFormat(sale.commission)} ل.س")
                            Text(sale.time, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
            item { Spacer(Modifier.height(20.dp)) }
        }
    }

    if (showConfirmation) {
        AlertDialog(
            onDismissRequest = { showConfirmation = false },
            title = { Text("تأكيد بيع الوحدات") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
                    SummaryLine("الشركة", company)
                    SummaryLine("رقم المستلم", phone)
                    SummaryLine("المبلغ", "${moneyFormat(amount)} ل.س")
                    SummaryLine("العمولة", "${moneyFormat(commission)} ل.س")
                    SummaryLine("الإجمالي", "${moneyFormat(amount + commission)} ل.س", true)
                    Text("هذه عملية تجريبية ولن يتم شحن الرصيد فعلياً.")
                }
            },
            confirmButton = {
                Button(onClick = {
                    val time = java.text.SimpleDateFormat("yyyy/MM/dd - HH:mm", java.util.Locale("ar")).format(java.util.Date())
                    sales.add(UnitSale(company, phone, amount, commission, time))
                    showConfirmation = false
                    message = "تم تسجيل العملية كتجريبية فقط. لم يتم شحن الرصيد."
                    phone = ""
                    amountText = ""
                }) { Text("تسجيل تجريبي") }
            },
            dismissButton = {
                TextButton(onClick = { showConfirmation = false }) { Text("رجوع") }
            }
        )
    }

    message?.let {
        AlertDialog(
            onDismissRequest = { message = null },
            title = { Text("تم التسجيل") },
            text = { Text(it) },
            confirmButton = { TextButton(onClick = { message = null }) { Text("حسناً") } }
        )
    }
}

@Composable
private fun SummaryLine(label: String, value: String, emphasized: Boolean = false) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(label, fontWeight = if (emphasized) FontWeight.Bold else FontWeight.Normal)
        Text(value, fontWeight = if (emphasized) FontWeight.Bold else FontWeight.Medium)
    }
}
