CREATE DATABASE AyurSutra;
USE AyurSutra;

-- Patients Table
CREATE TABLE Patients (
    patient_id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    age INT,
    gender VARCHAR(10),
    contact_number VARCHAR(15),
    address TEXT,
    email VARCHAR(100) UNIQUE,
    medical_history TEXT
);

-- Doctors Table
CREATE TABLE Doctors (
    doctor_id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    specialty VARCHAR(50),
    contact_number VARCHAR(15),
    email VARCHAR(100) UNIQUE
);

-- Treatments Table
CREATE TABLE Treatments (
    treatment_id INT PRIMARY KEY AUTO_INCREMENT,
    treatment_name VARCHAR(100) NOT NULL,
    description TEXT,
    duration_minutes INT,
    cost DECIMAL(10,2)
);

-- Appointments Table
CREATE TABLE Appointments (
    appointment_id INT PRIMARY KEY AUTO_INCREMENT,
    patient_id INT,
    doctor_id INT,
    treatment_id INT,
    appointment_date DATE,
    appointment_time TIME,
    status VARCHAR(20) DEFAULT 'Scheduled',
    FOREIGN KEY (patient_id) REFERENCES Patients(patient_id),
    FOREIGN KEY (doctor_id) REFERENCES Doctors(doctor_id),
    FOREIGN KEY (treatment_id) REFERENCES Treatments(treatment_id)
);

-- Prescriptions Table
CREATE TABLE Prescriptions (
    prescription_id INT PRIMARY KEY AUTO_INCREMENT,
    patient_id INT,
    doctor_id INT,
    medicine_name VARCHAR(100),
    dosage VARCHAR(50),
    instructions TEXT,
    prescribed_date DATE,
    FOREIGN KEY (patient_id) REFERENCES Patients(patient_id),
    FOREIGN KEY (doctor_id) REFERENCES Doctors(doctor_id)
);

-- Reminders Table
CREATE TABLE Reminders (
    reminder_id INT PRIMARY KEY AUTO_INCREMENT,
    patient_id INT,
    reminder_text VARCHAR(255),
    reminder_time DATETIME,
    status VARCHAR(20) DEFAULT 'Pending',
    FOREIGN KEY (patient_id) REFERENCES Patients(patient_id)
);

-- Emergency Alerts Table
CREATE TABLE EmergencyAlerts (
    alert_id INT PRIMARY KEY AUTO_INCREMENT,
    patient_id INT,
    alert_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    alert_status VARCHAR(20) DEFAULT 'Active',
    FOREIGN KEY (patient_id) REFERENCES Patients(patient_id)
);

-- Insert Sample Data
INSERT INTO Patients (name, age, gender, contact_number, address, email, medical_history)
VALUES ('Rahul Sharma', 32, 'Male', '9876543210', 'Delhi, India', 'rahul@gmail.com', 'Diabetes');

INSERT INTO Doctors (name, specialty, contact_number, email)
VALUES ('Dr. Ananya Gupta', 'Panchkarma', '9876500012', 'ananya@ayursutra.com');

INSERT INTO Treatments (treatment_name, description, duration_minutes, cost)
VALUES ('Virechana', 'Detoxification therapy', 60, 2000.00);

INSERT INTO Appointments (patient_id, doctor_id, treatment_id, appointment_date, appointment_time)
VALUES (1, 1, 1, '2025-09-20', '10:30:00');

INSERT INTO Prescriptions (patient_id, doctor_id, medicine_name, dosage, instructions, prescribed_date)
VALUES (1, 1, 'Triphala', '2 tablets', 'Take after dinner with warm water', '2025-09-17');

INSERT INTO Reminders (patient_id, reminder_text, reminder_time)
VALUES (1, 'Drink warm water', '2025-09-18 08:00:00');

INSERT INTO EmergencyAlerts (patient_id) VALUES (1);
