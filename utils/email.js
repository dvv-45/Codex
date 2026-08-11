const nodemailer = require('nodemailer')
const pug = require('pug')
const htmlToText = require('html-to-text');
const { text } = require('express');
const { login } = require('../controllers/authControler');

module.exports = class Email {

     constructor(user , url) {
        // user -> This tell to which user we have to send the mail
        // url -> This tells what url has to be send along with the mail
         this.to = user.email;
         this.from = `Natours <${process.env.SENDER_MAIL_ID}>`;
         this.url = url;
         this.firstName = user.name.split(' ')[0];
     }

     generateTransport() {
        console.log(process.env.NODE_ENV);
        
        if(process.env.NODE_ENV.includes('development')) {
           
        const transporter = nodemailer.createTransport({

        host : process.env.MAIL_HOST,
        port : process.env.MAIL_PRT,
        auth : {
            user : process.env.MAIL_USERNAME ,
            pass : process.env.MAIL_PASSWORD
        }
    });

        return transporter
        }
        else {
            //SendGrid to be implemented
            return 1;

        }

     }

    async sendMail(template , subject) {

        //Html file to rendered
        const html = pug.renderFile(`${__dirname}/../views/emails/${template}.pug` , 
            {
                firstName : this.firstName ,
                url : this.url ,
                subject : subject
            }
        );
           console.log("Html has been rendered");
           
        //Definin the mail options

        const mailoption = {
            from : this.from ,
            to : this.to ,
            subject ,
            html ,
           
        }

        //Create the transporter
         console.log("Tranporter creating...");
        const transporter = this.generateTransport();
        console.log("Tranporter created");
        
        await transporter.sendMail(mailoption)

     }

}