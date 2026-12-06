package com.kazia.app.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PhoneNumberValidatorTest {
    @Test
    fun acceptsTenDigitSyrianMobile() {
        assertTrue(PhoneNumberValidator.isValidSyrianMobile("0912345678"))
    }

    @Test
    fun rejectsInvalidMobile() {
        assertFalse(PhoneNumberValidator.isValidSyrianMobile("12345"))
        assertFalse(PhoneNumberValidator.isValidSyrianMobile("091234567"))
    }

    @Test
    fun calculatesCommission() {
        assertEquals(200L, CommissionCalculator.calculate(10_000L, 2.0))
    }
}
