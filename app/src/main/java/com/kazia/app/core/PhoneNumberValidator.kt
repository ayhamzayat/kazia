package com.kazia.app.core

object PhoneNumberValidator {
    fun isValidSyrianMobile(number: String): Boolean =
        number.matches(Regex("^09[0-9]{8}$"))
}

object CommissionCalculator {
    fun calculate(amount: Long, percentage: Double): Long {
        require(amount >= 0) { "المبلغ لا يمكن أن يكون سالباً" }
        require(percentage >= 0.0) { "نسبة العمولة لا يمكن أن تكون سالبة" }
        return (amount * percentage / 100.0).toLong()
    }
}
