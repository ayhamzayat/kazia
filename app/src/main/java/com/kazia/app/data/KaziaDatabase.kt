package com.kazia.app.data

import androidx.room.Database
import androidx.room.Entity
import androidx.room.PrimaryKey
import androidx.room.RoomDatabase

@Entity(tableName = "customers")
data class CustomerEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val name: String,
    val phone: String = "",
    val openingBalance: Long = 0,
    val debtLimit: Long = 0,
    val note: String = ""
)

@Entity(tableName = "transactions")
data class TransactionEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val type: String,
    val amount: Long,
    val accountName: String,
    val isCash: Boolean,
    val note: String = "",
    val createdAt: Long = System.currentTimeMillis()
)

@Database(
    entities = [CustomerEntity::class, TransactionEntity::class],
    version = 1,
    exportSchema = true
)
abstract class KaziaDatabase : RoomDatabase()
